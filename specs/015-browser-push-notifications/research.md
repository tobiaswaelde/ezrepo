# Research: Working Browser Push Notifications

## R1: Root cause

- **Finding**: An API without `WEB_PUSH_VAPID_*` answers `available: false`, and the page shows **Browser push unavailable** over HTTP and HTTPS. This was reproduced with a local API. The three variables are empty in `.env.example`, and Docker Compose passes `.env` through `env_file`, so a change needs a new container.
- **Finding**: A failed status request led to the same text, because `available` starts as `false`.
- **Open point**: Whether the affected installation has the variables cannot be checked from here.

## R2: How to know the devices of the current user

- **Decision**: The status contains the SHA-256 hashes of the endpoints of the current user. The page calculates the hash of its own endpoint and compares.
- **Rationale**: No additional request, no endpoint in a URL, and no new information about other users.
- **Alternatives considered**: Endpoint as query parameter: ends up in access logs. A separate check request with a body: one more endpoint for the same answer.

## R3: Subscriptions of another user or an old key

- **Decision**: The page removes the subscription of the browser and creates a new one.
- **Rationale**: Browsers refuse to subscribe with another key while a subscription exists. A new endpoint also avoids taking over the record of another user, which the API rejects.
- **Consequence**: The old record is removed at once if it belongs to the user. Otherwise the push service reports it as expired with the next message.

## R4: What counts as delivered

- **Decision**: No failed device and at least one reached device, including earlier attempts.
- **Rationale**: Failed devices are retried as before. Without a reached device, the administrator has to know.
- **Alternatives considered**: One reached device is always enough: would stop the retries for the others.

## R5: Waiting for the service worker

- **Decision**: Wait for `navigator.serviceWorker.ready`, for at most ten seconds.
- **Rationale**: This promise never settles when the installation fails.

## R6: Test in a real browser

- **Decision**: Send the message with `ServiceWorker.deliverPushMessage` to the production build.
- **Rationale**: It runs the real service worker and shows a real notification without a connection to the push service of Google.
- **Limit**: The way through the push service of a browser vendor has to be checked once in a real installation.

## Check of the complete way

- **Method**: A local API with VAPID keys sent a test and an issue event to a local HTTPS server in the role of the push service. The server decrypted the messages, and the production build in Chromium received them.
- **Finding**: Both notifications appeared with title, text, and link. With 403, 410, and without a subscription, the delivery failed with the matching reason, and the log contained the status code but neither the endpoint nor the response.
- **Limit**: Only the creation of the subscription by the push service of the browser vendor was replaced, because the test environment cannot reach it.
