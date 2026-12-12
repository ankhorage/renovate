---
'@ankhorage/renovate': patch
---

Keep the canonical dependency grouping from `default.json` (and `devtools-owner.json` for Devtools) during exact package-release rollouts, so a rollout no longer opens a duplicate ungrouped pull request. Consumer-specific package rules and rules contributed by presets that the canonical policy extends are not carried into the rollout run. Superseded branches are pruned by the existing reconcile run.
