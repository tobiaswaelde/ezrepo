# Research: Keep the Page While ezRepo Is Unavailable

## R1: How to tell a failure from a missing session

- **Decision**: A flag in the store that is only set when a token exists and the check fails with anything but 401.
- **Rationale**: The store already keeps the token in this case. Only the reason was lost.
- **Alternatives considered**: Keep the last known user in the browser: shows pages with outdated permissions.

## R2: How to show the message

- **Decision**: The middleware sets `unavailable` in the metadata of the target route, and `app.vue` shows the message instead of the page.
- **Rationale**: The address stays, the page does not send requests that would fail too, and the state changes together with the route.
- **Alternatives considered**: Abort the navigation: leaves an empty page on the first load. The error page of Nuxt: loses the layout and the language of the application. A message inside the normal layout: the sidebar sends about ten more requests.

## R3: How to try again

- **Decision**: Repeat the navigation to the same address with `force`. The global middleware checks the session again.
- **Rationale**: All access rules run before the page appears, and no reload of the application is needed.
- **Alternatives considered**: Only repeat the request: a page for administrators would appear before its rule was checked.

## R4: Does the request limit fit?

- **Finding**: `ThrottlerGuard` counts requests by client address **and endpoint**, not for the whole API. Checked with the real API: after 120 requests, `/auth/me` answers with 429 while `/settings` still answers normally. One page load sends 11 to 16 requests to different endpoints, and at most 3 to the same one, `/setup-progress`. So one client can load about 40 to 60 pages in a minute instead of ten, and `/auth/me` allows 120.
- **Decision**: Keep 120 requests per minute.
- **Rationale**: Normal use does not reach it. The same limit slows down guessing passwords at the sign-in endpoint, so a higher global value would weaken this.
- **Open point**: The API does not evaluate forwarded client addresses. Behind a reverse proxy, all users share one counter. This is enough for small teams. A setting for trusted proxies would be a separate feature, because a wrong value lets clients forge their address.
