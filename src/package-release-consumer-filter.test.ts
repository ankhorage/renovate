import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { describe, expect, test } from 'bun:test';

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

const rejection = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the promise to reject.');
};

interface FilterRepository {
  manifest?: unknown;
  managedWorkflow?: string;
  packageName?: string;
  readStatus?: number;
  treePaths?: string[];
  truncated?: boolean;
}

const createFilterGithub = (repository: FilterRepository) => ({
  rest: {
    git: {
      getTree: () =>
        Promise.resolve({
          data: {
            truncated: repository.truncated ?? false,
            tree: (repository.treePaths ?? []).map((path) => ({ path, type: 'blob' })),
          },
        }),
    },
    repos: {
      getContent: () =>
        repository.readStatus === undefined
          ? Promise.resolve({
              data: {
                content: Buffer.from(JSON.stringify(repository.manifest ?? {})).toString('base64'),
                type: 'file',
              },
            })
          : Promise.reject(
              Object.assign(new Error('read failed'), { status: repository.readStatus }),
            ),
    },
  },
});

const runConsumerFilter = (repository: FilterRepository): Promise<boolean> => {
  const sandbox = {
    Array,
    Buffer,
    Error,
    JSON,
    Promise,
    github: createFilterGithub(repository),
    ignoredPathSegments: new Set(['node_modules', 'vendor', 'test', 'tests']),
    managedWorkflow: repository.managedWorkflow ?? '',
    owner: 'ankhorage',
    packageName: repository.packageName ?? '@ankhorage/devtools',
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

const runManagedWorkflowLookup = (error: Error, rateLimited: boolean): Promise<unknown> => {
  const rateLimitFailures = new WeakSet<Error>();
  if (rateLimited) rateLimitFailures.add(error);
  const sandbox = {
    Buffer,
    Error,
    Promise,
    core: { warning: () => undefined },
    github: { rest: { repos: { getContent: () => Promise.reject(error) } } },
    owner: 'ankhorage',
    rateLimitFailures,
    repo: 'zora',
    repository: 'ankhorage/zora',
    waitingRepositories: [] as string[],
  };
  const code = `(async () => {
    for (const _ of [0]) {
      let managedWorkflow = '';
      ${extractBlock(rolloutWorkflow, 'managed-workflow-lookup')}
    }
    return waitingRepositories;
  })()`;
  return runInNewContext(code, sandbox) as Promise<unknown>;
};

describe('package rollout consumer filter', () => {
  const devtools = '@ankhorage/devtools';
  const react = { dependencies: { react: '^19.0.0' } };

  test('keeps repositories that declare the released package', async () => {
    for (const manifest of [
      { devDependencies: { [devtools]: '^2.0.0' } },
      { peerDependencies: { [devtools]: '^2.0.0' } },
      { overrides: { [devtools]: '2.1.0' } },
    ]) {
      expect(await runConsumerFilter({ manifest })).toBe(true);
    }
  });

  test('keeps repositories with Renovate-managed nested manifests outside workspaces', async () => {
    expect(
      await runConsumerFilter({ manifest: react, treePaths: ['examples/app/package.json'] }),
    ).toBe(true);
    expect(await runConsumerFilter({ readStatus: 404, treePaths: ['a/package.json'] })).toBe(true);
    expect(await runConsumerFilter({ manifest: react, truncated: true })).toBe(true);
  });

  test('skips repositories without the package or managed nested manifests', async () => {
    const ignored = ['package.json', 'node_modules/x/package.json', 'src/index.ts'];
    expect(await runConsumerFilter({ manifest: react, treePaths: ignored })).toBe(false);
    expect(
      await runConsumerFilter({ manifest: { dependencies: { [`${devtools}-extra`]: '^1.0.0' } } }),
    ).toBe(false);
    expect(await runConsumerFilter({ readStatus: 404 })).toBe(false);
  });
});

describe('managed workflow availability', () => {
  test('fails instead of converting exhausted rate-limit retries into waiting consumers', async () => {
    const rateLimitFailure = new Error('GitHub API rate limit is exhausted');
    expect(await rejection(runManagedWorkflowLookup(rateLimitFailure, true))).toBe(
      rateLimitFailure,
    );
  });

  test('keeps unavailable workflows and ordinary permission failures as waiting consumers', async () => {
    for (const failure of [
      Object.assign(new Error('Not Found'), { status: 404 }),
      Object.assign(new Error('Resource not accessible by integration'), { status: 403 }),
    ]) {
      expect(await runManagedWorkflowLookup(failure, false)).toEqual(['ankhorage/zora']);
    }
  });
});

describe('package rollout consumer filter for Renovate releases', () => {
  const renovate = '@ankhorage/renovate';
  const react = { dependencies: { react: '^19.0.0' } };
  const pinned = `jobs:
  renovate:
    uses: ankhorage/renovate/.github/workflows/changeset.yml@${'a'.repeat(40)} # renovate: workflow=v1.2.3
`;

  test('keeps repositories pinning the Renovate workflow for Renovate releases', async () => {
    expect(
      await runConsumerFilter({ managedWorkflow: pinned, packageName: renovate, readStatus: 404 }),
    ).toBe(true);
    expect(
      await runConsumerFilter({ manifest: react, managedWorkflow: pinned, packageName: renovate }),
    ).toBe(true);
  });

  test('applies normal package filtering when the workflow pin is not for a Renovate release', async () => {
    const unpinned = 'uses: ankhorage/renovate/.github/workflows/changeset.yml@main';
    const devtoolsPackage = '@ankhorage/devtools';
    expect(
      await runConsumerFilter({
        managedWorkflow: pinned,
        packageName: devtoolsPackage,
        readStatus: 404,
      }),
    ).toBe(false);
    expect(
      await runConsumerFilter({
        managedWorkflow: unpinned,
        packageName: renovate,
        readStatus: 404,
      }),
    ).toBe(false);
    expect(await runConsumerFilter({ packageName: renovate, readStatus: 404 })).toBe(false);
  });

  test('surfaces non-404 read failures instead of silently skipping', async () => {
    const error = await rejection(runConsumerFilter({ readStatus: 403 }));
    expect(String(error)).toContain('read failed');
  });
});
