---
'ezrepo': minor
---

Approve package updates in ezRepo and let your own n8n runner apply them. The runner creates one pull request with exactly the approved versions, merges patch and minor updates after all checks pass, and waits for a second confirmation before it merges a major update. Failed checks are repaired with configured rules or reported to the maintainers, and each request shows its complete history. ezRepo itself still never writes to a provider.
