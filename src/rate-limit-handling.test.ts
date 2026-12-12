import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { describe, expect, test } from 'bun:test';

const changesetWorkflow = readFileSync(
  new URL('../.github/workflows/changeset.yml', import.meta.url),
  'utf8',
);
const rolloutWorkflow = readFileSync(
  new URL('../.github/workflows/rollout-package-release.yml', import.meta.url),
  'utf8',
);
const extractBlock = (source: string, name: string): string => {
  const start = `// ${name}:start`;
  const end = `// ${name}:end`;
  const from = source.indexOf(start);
  const to = source.indexOf(end);
  if (from === -1 || to === -1) throw new Error(`Missing marker block ${name}.`);
  return source.slice(from + start.length, to);
};

interface RequestOptions {
  readonly method: string;
  readonly url: string;
}
type Request = (options: RequestOptions) => Promise<string>;
type Wrapper = (request: Request, options: RequestOptions) => Promise<string>;

const createWrapper = (workflow = changesetWorkflow) => {
  const delays: number[] = [];
  const handlers: Wrapper[] = [];
  const sandbox = {
    Date,
    Error,
    Math,
    Number,
    Promise,
    String,
    WeakSet,
    core: { warning: () => undefined },
    github: { hook: { wrap: (_name: string, handler: Wrapper) => handlers.push(handler) } },
    setTimeout: (callback: () => void, delay: number) => {
      delays.push(delay);
      callback();
    },
  };
  runInNewContext(extractBlock(workflow, 'rate-limit-handler'), sandbox);
  const [wrapper] = handlers;
  if (!wrapper) throw new Error('The rate-limit handler did not register.');
  return { delays, wrapper };
};

const httpError = (
  status: number,
  headers: Record<string, string>,
  message = 'API rate limit exceeded',
) => Object.assign(new Error(message), { response: { data: { message }, headers }, status });

const exhausted = (secondsFromNow: number) =>
  httpError(403, {
    'x-ratelimit-remaining': '0',
    'x-ratelimit-reset': String(Math.ceil(Date.now() / 1000) + secondsFromNow),
  });

const rejection = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
};

const options: RequestOptions = { method: 'GET', url: '/repos/ankhorage/zora/pulls/1' };

describe('commit job rate-limit handling', () => {
  test('is registered in the commit job and before installation repository discovery', () => {
    const [, afterPrepare = ''] = changesetWorkflow.split('\n  commit:');
    const [commitJob = '', mergeJob = ''] = afterPrepare.split('\n  merge:');
    expect(commitJob).toContain("github.hook.wrap('request'");
    expect(mergeJob).not.toContain("github.hook.wrap('request'");
    const rateLimitHandler = rolloutWorkflow.indexOf('// rate-limit-handler:start');
    const installationDiscovery = rolloutWorkflow.indexOf(
      'github.rest.apps.listReposAccessibleToInstallation',
    );
    expect(rateLimitHandler).toBeGreaterThan(-1);
    expect(rateLimitHandler).toBeLessThan(installationDiscovery);
  });

  test('passes successful and unrelated failures through without waiting', async () => {
    const { delays, wrapper } = createWrapper();
    expect(await wrapper(() => Promise.resolve('ok'), options)).toBe('ok');
    const forbidden = httpError(403, { 'x-ratelimit-remaining': '42' }, 'Resource not accessible');
    expect(await rejection(wrapper(() => Promise.reject(forbidden), options))).toBe(forbidden);
    const missing = httpError(404, {}, 'Not Found');
    expect(await rejection(wrapper(() => Promise.reject(missing), options))).toBe(missing);
    expect(delays).toEqual([]);
  });

  test('waits for a near primary reset and retries exactly once', async () => {
    const { delays, wrapper } = createWrapper();
    let calls = 0;
    const request: Request = () => {
      calls += 1;
      return calls === 1 ? Promise.reject(exhausted(60)) : Promise.resolve('ok');
    };
    expect(await wrapper(request, options)).toBe('ok');
    expect(calls).toBe(2);
    expect(delays).toHaveLength(1);
    expect(delays[0]).toBeGreaterThan(55_000);
    expect(delays[0]).toBeLessThanOrEqual(62_000);
  });

  test('does not retry a second exhaustion', async () => {
    const { wrapper } = createWrapper();
    let calls = 0;
    const failure = exhausted(5);
    const request: Request = () => {
      calls += 1;
      return Promise.reject(failure);
    };
    expect(await rejection(wrapper(request, options))).toBe(failure);
    expect(calls).toBe(2);
  });
});

describe('consumer discovery rate-limit handling', () => {
  test('retries a limited installation discovery request exactly once within the shared budget', async () => {
    const { delays, wrapper } = createWrapper(rolloutWorkflow);
    let calls = 0;
    const request: Request = () => {
      calls += 1;
      return calls === 1 ? Promise.reject(exhausted(60)) : Promise.resolve('repositories');
    };
    const installationOptions: RequestOptions = {
      method: 'GET',
      url: '/installation/repositories',
    };
    expect(await wrapper(request, installationOptions)).toBe('repositories');
    expect(calls).toBe(2);
    expect(delays).toHaveLength(1);
  });

  test('retries a limited manifest discovery request exactly once within the shared budget', async () => {
    const { delays, wrapper } = createWrapper(rolloutWorkflow);
    let calls = 0;
    const request: Request = () => {
      calls += 1;
      return calls === 1 ? Promise.reject(exhausted(60)) : Promise.resolve('manifest');
    };
    const manifestOptions: RequestOptions = {
      method: 'GET',
      url: '/repos/ankhorage/zora/contents/package.json',
    };
    expect(await wrapper(request, manifestOptions)).toBe('manifest');
    expect(calls).toBe(2);
    expect(delays).toHaveLength(1);
    expect(delays[0]).toBeGreaterThan(55_000);
    expect(delays[0]).toBeLessThanOrEqual(62_000);
  });

  test('propagates a non-rate-limit tree discovery failure without waiting', async () => {
    const { delays, wrapper } = createWrapper(rolloutWorkflow);
    const failure = httpError(500, {}, 'Internal Server Error');
    const treeOptions: RequestOptions = {
      method: 'GET',
      url: '/repos/ankhorage/zora/git/trees/HEAD',
    };
    expect(await rejection(wrapper(() => Promise.reject(failure), treeOptions))).toBe(failure);
    expect(delays).toEqual([]);
  });
});

describe('commit job rate-limit bounds', () => {
  test('fails fast with the reset time when the reset is beyond the wait budget', async () => {
    const { delays, wrapper } = createWrapper();
    let calls = 0;
    const request: Request = () => {
      calls += 1;
      return Promise.reject(exhausted(45 * 60));
    };
    const error = await rejection(wrapper(request, options));
    expect(String(error)).toMatch(/rate limit is exhausted until \d{4}-\d{2}-\d{2}T/u);
    expect(String(error)).toContain('Re-run this job');
    expect(calls).toBe(1);
    expect(delays).toEqual([]);
  });

  test('honors Retry-After for secondary limits and bounds the cumulative wait', async () => {
    const { delays, wrapper } = createWrapper();
    const secondary = () =>
      httpError(403, { 'retry-after': '400' }, 'You have exceeded a secondary rate limit.');
    let calls = 0;
    const flaky: Request = () => {
      calls += 1;
      return calls % 2 === 1 ? Promise.reject(secondary()) : Promise.resolve('ok');
    };
    expect(await wrapper(flaky, options)).toBe('ok');
    expect(await wrapper(flaky, options)).toBe('ok');
    expect(delays).toEqual([400_000, 400_000]);
    const error = await rejection(wrapper(() => Promise.reject(secondary()), options));
    expect(String(error)).toContain('not waiting beyond the bounded rate-limit budget');
    expect(delays).toHaveLength(2);
  });
});

describe('commit job Retry-After handling', () => {
  test('treats 429 with a valid Retry-After as limited without a secondary-limit message', async () => {
    const { delays, wrapper } = createWrapper();
    let calls = 0;
    const request: Request = () => {
      calls += 1;
      return calls === 1
        ? Promise.reject(httpError(429, { 'retry-after': '30' }, 'Too many requests'))
        : Promise.resolve('ok');
    };
    expect(await wrapper(request, options)).toBe('ok');
    expect(calls).toBe(2);
    expect(delays).toEqual([30_000]);
  });

  test('waits for the longer Retry-After when primary exhaustion is also present', async () => {
    const { delays, wrapper } = createWrapper();
    let calls = 0;
    const request: Request = () => {
      calls += 1;
      return calls === 1
        ? Promise.reject(
            httpError(429, {
              'retry-after': '300',
              'x-ratelimit-remaining': '0',
              'x-ratelimit-reset': String(Math.ceil(Date.now() / 1000) + 60),
            }),
          )
        : Promise.resolve('ok');
    };
    expect(await wrapper(request, options)).toBe('ok');
    expect(calls).toBe(2);
    expect(delays).toEqual([300_000]);
  });

  test('does not treat 429 without a valid Retry-After, or 403 permission errors, as limits', async () => {
    const { delays, wrapper } = createWrapper();
    for (const failure of [
      httpError(429, {}, 'Too many requests'),
      httpError(429, { 'retry-after': 'soon' }, 'Too many requests'),
      httpError(403, { 'retry-after': '30' }, 'Resource not accessible by integration'),
    ]) {
      expect(await rejection(wrapper(() => Promise.reject(failure), options))).toBe(failure);
    }
    expect(delays).toEqual([]);
  });
});
