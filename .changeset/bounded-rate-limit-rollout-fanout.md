---
'@ankhorage/renovate': patch
---

Limit package release rollouts to repositories that declare the released package, contain Renovate-managed nested package manifests, or, for Renovate releases, pin the managed workflow, and wait at most a bounded time for an exhausted GitHub API rate limit, including 429 responses with Retry-After, in the Changeset commit job.
