---
'@ankhorage/renovate': patch
---

Fix digest resolution for the immutable Renovate workflow release by tracking the published `v`-prefixed tag as `currentValue`, so Renovate looks up an existing tag and updates the pinned workflow commit SHA.
