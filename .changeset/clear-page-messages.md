---
'ezrepo': minor
---

Show one message with a retry for everything that failed to load on a page, without horizontal scrolling, and no longer
present failed lists as empty. Detect missing database migrations: ezRepo explains the problem in one banner, pauses
background jobs, and continues without a restart after the update. Error responses no longer contain database details.
