---
'@ankhorage/renovate': patch
---

Keep the canonical dependency grouping during exact package-release rollouts without overriding canonical ownership restrictions, so a rollout no longer opens a duplicate ungrouped pull request. Superseded branches are pruned by the existing reconcile run.
