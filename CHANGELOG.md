# @ankhorage/renovate

## 0.3.23

### Patch Changes

- 88978c9: Protect rollout consumer discovery from bounded GitHub API rate limits.
- 875692d: Grant the Renovate sync token read access to Dependabot alerts.

## 0.3.22

### Patch Changes

- a1d7d73: Limit package release rollouts to repositories that declare the released package, contain Renovate-managed nested package manifests, or, for Renovate releases, pin the managed workflow, and wait at most a bounded time for an exhausted GitHub API rate limit, including 429 responses with Retry-After, in the Changeset commit job.

## 0.3.21

### Patch Changes

- 45b532e: Fix digest resolution for the immutable Renovate workflow release by tracking the published `v`-prefixed tag as `currentValue`, so Renovate looks up an existing tag and updates the pinned workflow commit SHA.

## 0.3.20

### Patch Changes

- 89303b3: Preserve the trusted automerge metadata when rolling out an exact released package to managed consumers.

## 0.3.19

### Patch Changes

- 410f5ce: Force exact package-release rules after consumer presets so Devtools rollouts cannot be disabled by the canonical default-deny rule.

## 0.3.18

### Patch Changes

- 79a7501: Track reusable workflow updates through immutable Renovate releases instead of the moving main branch.

## 0.3.17

### Patch Changes

- 637b2cb: Update workflow actions to native Node 24 runtimes.

## 0.3.16

### Patch Changes

- 56a5c4d: Allow the three exact Devtools-managed TypeScript target configuration paths during trusted Renovate synchronization.

## 0.3.15

### Patch Changes

- 4bbe360: Update the Devtools bootstrap workflow digest in the same Renovate pull request as the installed caller.

## 0.3.14

### Patch Changes

- 96fd057: Route Bun runtime and type updates through the canonical Rules owner; prevent direct consumer drift and remove the obsolete Policy-owner preset.

## 0.3.13

### Patch Changes

- 475e760: Run trusted consumer repository synchronization directly through the released Devtools provider instead of resolving the global Ankh provider catalog.

## 0.3.12

### Patch Changes

- 6cb49d6: Prevent generic Renovate updates from changing Studio dependencies owned by the Expo Runtime platform contract.

## 0.3.11

### Patch Changes

- e2db647: Reconcile each consumer repository immediately after a trusted Renovate automerge so sibling Renovate pull requests are regenerated against the new base branch.

## 0.3.10

### Patch Changes

- a2d6d25: Retry trusted Renovate automerges when GitHub reports a transient base-branch modification race.

## 0.3.9

### Patch Changes

- 92c6b72: Stop creating package releases for Renovate updates that only change development tooling, the package manager, or managed workflows.

## 0.3.8

### Patch Changes

- b277ab1: Reconcile every managed repository against the full Renovate policy and prune stale dependency branches without limiting concurrent update lanes.

## 0.3.7

### Patch Changes

- 0fe66b5: Enable GitHub platform automerge for validated Renovate pull requests and remove Renovate branch and
  pull-request concurrency caps.

## 0.3.6

### Patch Changes

- 8480e47: Widen peer dependency ranges when newer compatible lines are discovered so library updates preserve previously supported consumer versions instead of narrowing them.

## 0.3.5

### Patch Changes

- 18098ae: Group external npm dependency updates into one consumer integration lane, cap Renovate at four concurrent branches and pull requests per repository, and rebase active dependency branches whenever main advances.

## 0.3.4

### Patch Changes

- dcd0fdd: Align Renovate usage metadata with the current Paradox documentation policy so release documentation can be generated again.
- 4e0e757: Keep TypeScript below 7 until the canonical lint toolchain declares TypeScript 7 compatibility.
- 872c5c0: Create a patch Changeset for every publishable Renovate pull request, including external development dependencies and managed workflow updates. Reconcile stale Bun lockfiles before selecting the exact released Devtools toolchain.
- 490a24f: Scope package-release rollouts to the exact released package and refresh the GitHub App token after any workflow-bootstrap wait.

## 0.3.3

### Patch Changes

- b17faf8: Allow trusted consumer synchronization to write the exact Devtools-managed root agent instruction symlinks without broadening the managed write boundary.

## 0.3.2

### Patch Changes

- 01ce3a3: Stop creating empty Changesets for no-release Renovate updates.

## 0.3.1

### Patch Changes

- bdacf8a: Automerge every validated npm dependency update across patch, minor, and major releases, and
  keep grouped owner dependencies on the latest release line instead of parallel older majors.

## 0.3.0

### Minor Changes

- 81fe247: Add the Policy-owner preset for grouped canonical Bun runtime and Bun-types updates in ankhorage/policy.

## 0.2.18

### Patch Changes

- 499dc2a: Keep standalone public example package manifests visible to Renovate while retaining standard dependency, vendor, test, and fixture exclusions.

## 0.2.17

### Patch Changes

- 39ebca5: Keep trusted Renovate prepare and commit managed-path inventories aligned so consumer synchronization reaches the ordinary CI-triggering write path.

## 0.2.16

### Patch Changes

- 0131fb5: Trigger an immediate exact-version Renovate rollout for every published Ankhorage package instead of only Devtools releases.

## 0.2.15

### Patch Changes

- bbdb683: Isolate Devtools release rollouts per consumer so a slow protocol migration cannot block every repository or exhaust the shared GitHub App rate limit.

## 0.2.14

### Patch Changes

- 1a607b4: Document selected-repository Renovate Sync App bootstrap policy and fail Devtools rollouts when the
  consumer registry contains repositories outside the App installation.

## 0.2.13

### Patch Changes

- ec1b9ff: Add the new `ankhorage/game` and `ankhorage/zora-game` repositories to the managed Devtools
  consumer rollout list.

## 0.2.12

### Patch Changes

- a0f85a0: Explicitly enable the Bun and custom regex managers in the canonical consumer preset so self-hosted Renovate configuration cannot silently disable Ankhorage package propagation.

## 0.2.11

### Patch Changes

- e3679ed: Delete validated same-repository Renovate branches after their pull requests merge so later dependency updates cannot remain blocked by retained edited heads.

## 0.2.10

### Patch Changes

- 3688ded: Allow the trusted Renovate automerge gate to run after a maintainer retries or updates a pull request.

## 0.2.9

### Patch Changes

- 1c0c770: Recognize the current PR-author trust condition when selecting rollout-ready repositories.

## 0.2.8

### Patch Changes

- a036e08: Allow the scoped Renovate merge token to merge validated workflow updates.

## 0.2.7

### Patch Changes

- 8e972a4: Use the caller-scoped GitHub token for read-only automerge checks while reserving the Renovate Sync App token for writes.

## 0.2.6

### Patch Changes

- bb563fa: Read automerge gate state through a repository-scoped App token so older consumer callers can invoke the current reusable workflow.

## 0.2.5

### Patch Changes

- 44a7c5f: Recognize the Renovate Sync GitHub App bot login when preparing and merging dependency updates.

## 0.2.4

### Patch Changes

- 100f4e9: Trust Renovate pull request authors when synchronizing updates, regardless of who triggers a rerun.

## 0.2.3

### Patch Changes

- 9e5f25a: Derive trusted Devtools-managed skill paths from their ownership manifest so new released skills do not block Renovate synchronization.

## 0.2.2

### Patch Changes

- 9850e21: Run immediate Devtools consumer rollouts on Node.js 24 as required by current Renovate.

## 0.2.1

### Patch Changes

- 9758db0: Synchronize the current Devtools release workflow and managed repository policy.

## 0.2.0

### Minor Changes

- 03f29fb: Merge explicitly eligible Renovate updates after the synchronized head passes CI without review findings.

## 0.1.12

### Patch Changes

- d3f138f: Trigger registered Devtools consumer updates immediately after each published release.

## 0.1.11

### Patch Changes

- 5111b74: Allow trusted consumer synchronization to use the exact Devtools release selected by Bun for a compatible declared package range.

## 0.1.10

### Patch Changes

- dc0c050: Keep the immutable consumer synchronization workflow pin current through a dedicated Renovate
  update before Devtools-managed skill synchronization runs.

## 0.1.9

### Patch Changes

- 70c6d2f: Authorize the exact Devtools-managed `zora-designer` skill tree only when its ownership manifest declares and hashes each synchronized file.

## 0.1.8

### Patch Changes

- df2d580: Automatically merge every green npm patch update while preserving synchronized Devtools ownership of the canonical development toolchain.

## 0.1.7

### Patch Changes

- 1721d24: Authorize the exact Devtools-managed `ankhorage-coding-rules` skill root in the trusted Renovate synchronization workflow while preserving the existing traversal and unexpected-path protections.

## 0.1.6

### Patch Changes

- 4deba0b: Commit trusted Renovate synchronization output through the repository-scoped Ankhorage Renovate
  Sync GitHub App so normal pull-request CI starts without manual workflow approval.

## 0.1.5

### Patch Changes

- ae2cde4: Authorize deterministic Renovate synchronization of the Devtools-managed root agent guide and canonical project-structure skill, including narrowly scoped stale skill-file deletions.

## 0.1.4

### Patch Changes

- a798ac9: Bootstrap consumers from the legacy Changeset-only workflow pin to the released automatic Devtools synchronization workflow.

## 0.1.3

### Patch Changes

- 7d4a510: Recreate split Ankhorage library and Devtools toolchain updates on distinct clean Renovate branches.

## 0.1.2

### Patch Changes

- aad51d0: Extend the trusted Renovate workflow with a Devtools-owner mode that runs only the fixed
  base-commit synchronization entrypoint in its read-only preparation job, proves byte stability and
  current status, and commits the validated owner-managed policy output through the existing Git API
  write boundary.

## 0.1.1

### Patch Changes

- 8f1fd6a: Restrict automated dependency updates to packages in the `@ankhorage` scope.
- c9ee948: Publish separate Renovate policies for normal consumers and the Devtools owner repository, and
  automatically synchronize consumer Renovate branches with their exact selected Ankh and Devtools
  releases through the least-privileged reusable workflow, using the workflow's exact canonical Ankh
  CLI pin when a Devtools-only consumer does not declare the CLI itself.

## 0.1.0

### Minor Changes

- b7305e8: Add safe automatic Changeset creation and green-CI automerge for Ankhorage dependency updates.
- f4526fd: Establish the standalone Renovate policy package and canonical Ankhorage preset.

### Patch Changes

- 38e46ee: Bump Ankhorage dependency ranges so every package release can propagate to downstream repositories.

## 0.0.0

Initial package foundation.
