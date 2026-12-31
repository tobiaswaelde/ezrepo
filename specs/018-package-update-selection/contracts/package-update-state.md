# Contract: State of the Active Request of a Package Update

`GET /api/v1/package-updates` returns one additional field per update.

| Field                | Type                         | Meaning                                                      |
| -------------------- | ---------------------------- | ------------------------------------------------------------ |
| `activeRequestId`    | UUID or `null`               | Unchanged. Active request for this update                    |
| `activeRequestState` | `UpdateRequestState` or null | New. State of this request; `null` without an active request |

- Both fields are `null`, or both have a value.
- `COMPLETED` and `CANCELLED` never appear, because a finished request releases its updates.
- The access does not change. Whoever can read an update can already read its requests.
- The field cannot be used for filters, sorting, or groups.

The endpoints for approvals do not change.
