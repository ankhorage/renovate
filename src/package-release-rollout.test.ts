import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

import { describe, expect, test } from 'bun:test';

const registry = JSON.parse(
  readFileSync(new URL('../release-consumers.json', import.meta.url), 'utf8'),
) as { readonly repositories: readonly string[] };
const workflow = readFileSync(
  new URL('../.github/workflows/rollout-package-release.yml', import.meta.url),
  'utf8',
);
const releaseWorkflow = readFileSync(
  new URL('../.github/workflows/release.yml', import.meta.url),
  'utf8',
);

describe('package release rollout registry', () => {
  test('lists every reviewed managed package consumer exactly once', () => {
    expect(registry.repositories).toHaveLength(36);
    expect(new Set(registry.repositories).size).toBe(registry.repositories.length);
    expect(registry.repositories).toContain('ankhorage/apm');
    expect(registry.repositories).toContain('ankhorage/atlas');
    expect(registry.repositories).toContain('ankhorage/ch-fusspflege-massagen');
    expect(registry.repositories).toContain('ankhorage/devtools');
    expect(registry.repositories).toContain('ankhorage/infra-local');
    expect(registry.repositories).toContain('ankhorage/infra-minikube');
    expect(registry.repositories).toContain('ankhorage/db-supabase');
    expect(registry.repositories).not.toContain('ankhorage/supabase-db');
    expect(registry.repositories).toContain('ankhorage/secrets-supabase-vault');
    expect(registry.repositories).not.toContain('ankhorage/supabase-vault');
    expect(registry.repositories).not.toContain('ankhorage/local');
    expect(registry.repositories).not.toContain('ankhorage/minikube');
    expect(registry.repositories).toContain('ankhorage/studio');
    expect(registry.repositories).toContain('ankhorage/renovate');
    expect(registry.repositories).not.toContain('ankhorage/api-gateway');
    expect(registry.repositories).not.toContain('ankhorage/gh');
    expect(registry.repositories).not.toContain('ankhorage/zora-chess');
    expect(registry.repositories).not.toContain('ankhorage/zora-game');
    expect(registry.repositories).not.toContain('ankhorage/zora-navigation');
    expect(registry.repositories).not.toContain('ankhorage/zora-tabletop');
    for (const repository of registry.repositories) {
      expect(repository).toMatch(/^ankhorage\/[a-z0-9-]+$/);
    }
  });
});

describe('package release rollout validation', () => {
  test('accepts one exact Ankhorage package release identity', () => {
    expect(workflow).toContain('repository_dispatch:');
    expect(workflow).toContain('package-release');
    expect(workflow).not.toContain('devtools-release');
    expect(workflow).toContain('package_name:');
    expect(workflow).toContain('source_repository:');
    expect(workflow).toContain('Package rollout requires one valid @ankhorage package name.');
    expect(workflow).toContain('Package rollout requires one exact published semver version.');
    expect(workflow).toContain('Package rollout requires one valid Ankhorage source repository.');
    expect(workflow).toContain('/^@ankhorage\\/[a-z0-9][a-z0-9-]*$/');
    expect(workflow).toContain('/^\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?$/');
  });

  test('verifies the exact npm artifact before scheduling consumers', () => {
    expect(workflow).toContain('https://registry.npmjs.org/');
    expect(workflow).toContain('encodeURIComponent(packageName)');
    expect(workflow).toContain('encodeURIComponent(version)');
    expect(workflow).toContain('releaseManifest?.name !== packageName');
    expect(workflow).toContain('releaseManifest?.version !== version');
    expect(workflow).toContain(
      'The npm release manifest does not match the dispatched package identity.',
    );
  });

  test('targets only reviewed App-visible consumers and excludes the source repository', () => {
    expect(workflow).toContain("fs.readFileSync('release-consumers.json', 'utf8')");
    expect(workflow).toContain('github.rest.apps.listReposAccessibleToInstallation');
    expect(workflow).toContain(
      'The ankhorage-renovate-sync GitHub App installation does not include registered package consumers',
    );
    expect(workflow).toContain('(repository) => repository !== sourceRepository');
    expect(workflow).toContain(
      "github.event.pull_request.user.login == 'ankhorage-renovate-sync[bot]'",
    );
    expect(workflow).toContain('RENOVATE_REPOSITORIES: ${{ matrix.repository }}');
    expect(workflow).toContain('RENOVATE_REQUIRE_CONFIG: required');
  });
});

describe('release recovery contract', () => {
  test('recovers the current release from its exact version commit', () => {
    expect(releaseWorkflow).toContain('release_sha=""');
    expect(releaseWorkflow).toContain('for candidate_sha in $(git rev-list HEAD)');
    expect(releaseWorkflow).toContain(
      'Recovering canonical release commit $release_sha for version $current_version without another version bump.',
    );
    expect(releaseWorkflow).toContain('echo "release_sha=$release_sha" >> "$GITHUB_OUTPUT"');
  });
});

describe('package release rollout execution', () => {
  test('keeps the immutable workflow protocol gate specific to Devtools releases', () => {
    expect(workflow).toContain("if (packageName === '@ankhorage/devtools')");
    expect(workflow).toContain('let requiredProtocol = 0;');
    expect(workflow).toContain('if (requiredProtocol === 0)');
    expect(workflow).toContain("core.setOutput('compatible', 'true')");
    expect(workflow).toContain(
      'The canonical Renovate sync protocol cannot satisfy this Devtools release.',
    );
    expect(workflow).toContain('Update the immutable Renovate workflow first');
    expect(workflow).toContain("Wait for this repository's compatible immutable Renovate workflow");
  });

  test('serializes releases per package without cancelling an in-flight rollout', () => {
    expect(workflow).toContain(
      'group: package-release-rollout-${{ github.event.client_payload.package_name || inputs.package_name }}',
    );
    expect(workflow).not.toContain('group: package-release-rollout\n');
    expect(workflow).toContain('cancel-in-progress: false');
    expect(workflow).toContain("node-version: '24'");
  });
});

describe('package release rollout rule composition', () => {
  test('guarantees the exact released package while retaining canonical grouping', () => {
    const forcedConfig = readReleaseForceConfig('@ankhorage/devtools', '2.18.0', 'ankhorage/zora');
    const canonicalRules = readCanonicalRules('default.json');

    expect(forcedConfig.pruneStaleBranches).toBe(false);
    expect(forcedConfig.packageRules.slice(0, canonicalRules.length)).toEqual(canonicalRules);
    expect(forcedConfig.packageRules.slice(canonicalRules.length)).toEqual([
      {
        matchDatasources: ['npm'],
        matchPackageNames: ['*'],
        enabled: false,
      },
      {
        matchDatasources: ['npm'],
        matchPackageNames: ['@ankhorage/devtools'],
        enabled: true,
        labels: ['dependencies', 'renovate:automerge'],
        rangeStrategy: 'bump',
        automerge: true,
        automergeType: 'pr',
        platformAutomerge: true,
        allowedVersions: '2.18.0',
        recreateWhen: 'always',
      },
    ]);
    expect(forcedConfig.packageRules.at(-1)).not.toHaveProperty('groupName');
    expect(JSON.stringify(canonicalRules)).toContain('ankhorage-cli-and-devtools-toolchain');
    expect(workflow).toContain('RENOVATE_FORCE: ${{ steps.release-rules.outputs.config }}');
    expect(workflow).toContain("RENOVATE_PR_HOURLY_LIMIT: '0'");
    expect(workflow).toContain('id: rollout-app-token');
    expect(workflow).toContain('RENOVATE_TOKEN: ${{ steps.rollout-app-token.outputs.token }}');
    expect(workflow).toContain('bun x renovate');
    expect(workflow).not.toContain('git push');
    expect(workflow).not.toContain('pulls.create');
  });
});

describe('package release rollout owner rules and pruning', () => {
  test('adds the Devtools owner rules only for the Devtools repository', () => {
    const ownerRules = readCanonicalRules('devtools-owner.json');
    const ownerConfig = readReleaseForceConfig('@ankhorage/apm', '0.8.9', 'ankhorage/devtools');
    const consumerConfig = readReleaseForceConfig('@ankhorage/apm', '0.8.9', 'ankhorage/zora');

    expect(ownerRules.length).toBeGreaterThan(0);
    expect(JSON.stringify(ownerConfig.packageRules)).toContain('Devtools-owned toolchain');
    expect(JSON.stringify(consumerConfig.packageRules)).not.toContain('Devtools-owned toolchain');
  });

  test('prunes branches superseded by the canonical grouping after the forced run', () => {
    const forcedRun = workflow.indexOf('- name: Run Renovate immediately for the released package');
    const pruneRun = workflow.indexOf(
      '- name: Prune superseded Renovate branches with the canonical policy',
    );
    const pruneStep = workflow.slice(pruneRun);

    expect(forcedRun).toBeGreaterThan(-1);
    expect(pruneRun).toBeGreaterThan(forcedRun);
    expect(pruneStep).toContain('RENOVATE_TOKEN: ${{ steps.rollout-app-token.outputs.token }}');
    expect(pruneStep).toContain('bun x renovate');
    expect(pruneStep).not.toContain('RENOVATE_FORCE');
    expect(pruneStep).not.toContain('pruneStaleBranches');
  });
});

type ReleasePackageRule = Readonly<Record<string, unknown>>;
type ReleaseForceConfig = Readonly<{
  packageRules: ReleasePackageRule[];
  pruneStaleBranches: boolean;
}>;

/*** Read the package rules declared by one canonical preset file. */
function readCanonicalRules(file: string): ReleasePackageRule[] {
  const preset: unknown = JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
  if (typeof preset !== 'object' || preset === null || !('packageRules' in preset)) {
    throw new Error(`${file} does not declare package rules.`);
  }
  return preset.packageRules as ReleasePackageRule[];
}

/*** Run the managed rule-composition step with the given rollout inputs and return its forced config. */
function readReleaseForceConfig(
  packageName: string,
  version: string,
  targetRepository: string,
): ReleaseForceConfig {
  const stepStart = workflow.indexOf('- name: Compose the exact-release Renovate rules');
  const scriptMarker = 'script: |\n';
  const scriptStart = workflow.indexOf(scriptMarker, stepStart);
  if (stepStart < 0 || scriptStart < 0) {
    throw new Error('Package rollout workflow does not compose the exact-release rules.');
  }
  const scriptEnd = workflow.indexOf('\n\n      - name:', scriptStart);
  const script = workflow
    .slice(scriptStart + scriptMarker.length, scriptEnd)
    .split('\n')
    .map((line) => line.slice(12))
    .join('\n');
  const outputs = new Map<string, string>();
  runInNewContext(`(function () {\n${script}\n})();`, {
    require: createRequire(import.meta.url),
    process: {
      env: {
        ROLLOUT_PACKAGE_NAME: packageName,
        ROLLOUT_VERSION: version,
        TARGET_REPOSITORY: targetRepository,
      },
    },
    core: { setOutput: (name: string, value: string) => outputs.set(name, value) },
  });
  const config = outputs.get('config');
  if (!config) throw new Error('Package rollout rule composition produced no config.');
  return JSON.parse(config) as ReleaseForceConfig;
}
