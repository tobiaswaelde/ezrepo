# Research: Synchronize Repositories with Dependabot Alerts

## R1: Pagination of Dependabot alerts

- **Finding**: The [GitHub documentation](https://docs.github.com/en/rest/dependabot/alerts) lists `per_page` (maximum 100), `before`, and `after` for this endpoint, with the cursor "as given in the Link header". It does not list `page`. The issue confirms that `page` returns 400.
- **Decision**: Request the first page with `per_page=100` only. Take the query string of the `rel="next"` link for each following page, and stop when there is no such link.
- **Rationale**: The link is the documented source of the cursor. The full query string also works for older GitHub Enterprise Server versions that may use other parameters.
- **Alternatives considered**: Use the cursor for all three types. Code scanning and secret scanning work today, so a change would only add risk. `per_page=100` without further pages would lose alerts.

## R2: Host of the next page

- **Decision**: Use only the query string of the link. Host and path come from the configured instance as before.
- **Rationale**: The access token never leaves the configured instance, and base URLs behind a proxy keep working.
- **Alternatives considered**: Request the link directly and compare its origin first. This needs more code and fails behind a proxy.

## R3: Errors of one alert type

- **Finding**: `readAlertKind` already turns 403 and 404 into `UNAVAILABLE`. The synchronization then continues and ends as `WARNING` with the names of the types. Stored alerts stay unchanged.
- **Decision**: Treat every 4xx status as `UNAVAILABLE`, except 401, 408, 425, and rate limits. The reason for statuses other than 403 and 404 says that the provider rejected the request.
- **Rationale**: These errors are permanent and are not retried by `providerRetryDecision`, so failing gains nothing. 401 concerns the whole account. 408, 425, 5xx, and network errors are retried, and rate limits have to pause the account.
- **Alternatives considered**: Leave this unchanged: fixes the reported error, but the next rejected request would stop workflow runs again. Catch all errors: would hide invalid tokens and disable retries.

## R4: Tests

- `github-actions.adapter.spec.ts` answers requests in call order and does not check the URL. This is why the error was not found. The new tests answer by URL and reject `page` for Dependabot alerts with 400.
