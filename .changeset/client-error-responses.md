---
'ezrepo': patch
---

Answer a malformed ID in the path of an API request with status 400 instead of an internal server error, and explain in
the response when a request body is too large.
