---
'ezrepo': patch
---

Answer requests with a duplicate value or a record that is still in use with status 409, and requests for a missing
record with status 404, instead of an internal server error. The API also logs unexpected errors with their type and
location, but without their message, because it can contain stored values.
