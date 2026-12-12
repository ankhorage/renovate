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

const createWrapper = () => {
  const delays: number[] = [];
  const handlers: Wrapper[] = [];
  const sandbox = {
    Date,
    Error,
    Math,
    Number,
    Promise,
    String,
    core: { warning: () => undefined },
    github: { hook: { wrap: (_name: string, handler: Wrapper) => handlers.push(handler) } },
    setTimeout: (callback: () => void, delay: number) => {
      delays.push(delay);
      callback();
    },
  };
  runInNewContext(extractBlock(changesetWorkflow, 'rate-limit-handler'), sandbox);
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
  test('is registered only in the commit job', () => {
    const [, afterPrepare = ''] = changesetWorkflow.split('\n  commit:');
    const [commitJob = '', mergeJob = ''] = afterPrepare.split('\n  merge:');
    expect(commitJob).toContain("github.hook.wrap('request'");
    expect(mergeJob).not.toContain("github.hook.wrap('request'");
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

const runConsumerFilter = (
  manifest: unknown,
  status?: number,
  managedWorkflow = '',
  packageName = '@ankhorage/devtools',
): Promise<boolean> => {
  const sandbox = {
    Array,
    Buffer,
    Error,
    JSON,
    Promise,
    github: {
      rest: {
        repos: {
          getContent: () =>
            status === undefined
              ? Promise.resolve({
                  data: {
                    content: Buffer.from(JSON.stringify(manifest)).toString('base64'),
                    type: 'file',
                  },
                })
              : Promise.reject(Object.assign(new Error('read failed'), { status })),
        },
      },
    },
    managedWorkflow,
    owner: 'ankhorage',
    packageName,
    repo: 'zora',
    repository: 'ankhorage/zora',
    skippedRepositories: [] as string[],
  };
  const code = `(async () => {
    for (const _ of [0]) {
      ${extractBlock(rolloutWorkflow, 'consumer-filter')}
      return true;
    }
    return false;
  })()`;
  return runInNewContext(code, sandbox) as Promise<boolean>;
};

describe('package rollout consumer filter', () => {
  const devtools = '@ankhorage/devtools';

  test('keeps repositories that declare the released package', async () => {
    expect(await runConsumerFilter({ devDependencies: { [devtools]: '^2.0.0' } })).toBe(true);
    expect(await runConsumerFilter({ peerDependencies: { [devtools]: '^2.0.0' } })).toBe(true);
    expect(await runConsumerFilter({ overrides: { [devtools]: '2.1.0' } })).toBe(true);
  });

  test('keeps workspace roots because member manifests are not inspected', async () => {
    expect(await runConsumerFilter({ workspaces: ['packages/*'] })).toBe(true);
  });

  test('skips repositories that do not declare the released package', async () => {
    expect(await runConsumerFilter({ dependencies: { [`${devtools}-extra`]: '^1.0.0' } })).toBe(
      false,
    );
    expect(await runConsumerFilter({ dependencies: { react: '^19.0.0' } })).toBe(false);
    expect(await runConsumerFilter({}, 404)).toBe(false);
  });

  test('keeps repositories pinning the Renovate workflow for Renovate releases', async () => {
    const renovate = '@ankhorage/renovate';
    const pinned = `jobs:
  renovate:
    uses: ankhorage/renovate/.github/workflows/changeset.yml@${'a'.repeat(40)} # renovate: workflow=v1.2.3
`;
    expect(await runConsumerFilter({}, 404, pinned, renovate)).toBe(true);
    expect(
      await runConsumerFilter({ dependencies: { react: '^19.0.0' } }, undefined, pinned, renovate),
    ).toBe(true);
  });

  test('applies normal package filtering when the workflow pin is not for a Renovate release', async () => {
    const renovate = '@ankhorage/renovate';
    const pinned = `uses: ankhorage/renovate/.github/workflows/changeset.yml@${'a'.repeat(40)} # renovate: workflow=v1.2.3`;
    expect(await runConsumerFilter({}, 404, pinned)).toBe(false);
    expect(
      await runConsumerFilter(
        {},
        404,
        'uses: ankhorage/renovate/.github/workflows/changeset.yml@main',
        renovate,
      ),
    ).toBe(false);
    expect(await runConsumerFilter({}, 404, '', renovate)).toBe(false);
  });

  test('surfaces non-404 read failures instead of silently skipping', async () => {
    const error = await rejection(runConsumerFilter({}, 403));
    expect(String(error)).toContain('read failed');
  });
});
