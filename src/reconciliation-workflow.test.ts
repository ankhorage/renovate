import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'bun:test';

const workflow = readFileSync(
  new URL('../.github/workflows/reconcile.yml', import.meta.url),
  'utf8',
);

describe('Renovate reconciliation workflow', () => {
  test('runs on policy changes, targeted dispatches, daily, and manually', () => {
    expect(workflow).toContain('schedule:');
    expect(workflow).toContain("cron: '17 3 * * *'");
    expect(workflow).toContain('repository_dispatch:');
    expect(workflow).toContain('- renovate-reconcile');
    expect(workflow).toContain('workflow_dispatch:');
    expect(workflow).toContain('- .github/workflows/changeset.yml');
    expect(workflow).toContain('- default.json');
    expect(workflow).toContain('- release-consumers.json');
  });

  test('sweeps the registry or one validated targeted repository', () => {
    expect(workflow).toContain("fs.readFileSync('release-consumers.json', 'utf8')");
    expect(workflow).toContain("context.eventName === 'repository_dispatch'");
    expect(workflow).toContain('context.payload.client_payload?.repository');
    expect(workflow).toContain('!uniqueRepositories.has(requestedRepository)');
    expect(workflow).toContain('JSON.stringify([requestedRepository])');
    expect(workflow).toContain('repository: ${{ fromJSON(needs.prepare.outputs.repositories) }}');
    expect(workflow).toContain('RENOVATE_REPOSITORIES: ${{ matrix.repository }}');
    expect(workflow).toContain("RENOVATE_AUTODISCOVER: 'false'");
    expect(workflow).toContain("RENOVATE_ONBOARDING: 'false'");
  });

  test('keeps the runner reproducible without throttling Renovate branches', () => {
    expect(workflow).toContain('bun install --frozen-lockfile --ignore-scripts');
    expect(workflow).toContain('max-parallel: 4');
    expect(workflow).toContain(
      "group: renovate-reconciliation-${{ github.event.client_payload.repository || 'all' }}",
    );
    expect(workflow).toContain('cancel-in-progress: true');
  });

  test('mints the Renovate token with read access to Dependabot alerts', () => {
    expect(workflow).toContain('permission-vulnerability-alerts: read');
  });
});
