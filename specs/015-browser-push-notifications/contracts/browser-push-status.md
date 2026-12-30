# Contract: Browser Push Status

`GET /api/v1/browser-push`, for signed-in users.

| Field               | Type             | Description                                                                      |
| ------------------- | ---------------- | -------------------------------------------------------------------------------- |
| `available`         | `boolean`        | Whether all three VAPID variables are set                                        |
| `publicKey`         | `string \| null` | Public VAPID key, or `null` without configuration                                |
| `subscriptionCount` | `number`         | Number of devices of the current user                                            |
| `endpointHashes`    | `string[]`       | New: SHA-256 hash of each endpoint of the current user, as lowercase hexadecimal |

The other endpoints do not change. A subscription of another user is still rejected with 403.
