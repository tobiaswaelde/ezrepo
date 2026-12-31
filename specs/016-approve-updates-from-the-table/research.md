# Research: Approve Updates from the Table

## R1: How to approve a mixed selection

- **Decision**: The web application splits the selection into requests that the API already accepts, and sends them one after the other.
- **Rationale**: The rules of the API stay the only authority, and each request has its own pull request and history anyway. A failure affects only its own request.
- **Alternatives considered**: A new endpoint for several repositories: needs a partial result in the contract without a benefit.

## R2: Two versions of one package

- **Decision**: Selecting one version replaces another selected version of the same package in the same file. Selecting all rows prefers patch and minor versions.
- **Rationale**: Two pull requests would change the same line. After the first merge, the second one no longer matches the approved versions.
- **Alternatives considered**: Show an error after the approval: the user could not see the reason in advance.

## R3: Where the state comes from

- **Decision**: Add `activeRequestState` to the package update, next to `activeRequestId`.
- **Rationale**: One request loads all rows. Read access to updates and to their requests depends on the same repositories, and viewers can already open the request.
- **Alternatives considered**: Join the list of recent requests in the browser: it is limited to the latest entries, so older active requests would have no state.

## R4: How to refresh

- **Decision**: Repeat the reload of the table, the list, and the counters every 15 seconds while an active request is visible and the tab is not hidden. The detail page uses the same interval.
- **Rationale**: The reload keeps groups, pages, and scroll position. States change only once per minute on the server.
- **Alternatives considered**: Push through the existing socket: needs new events for each state change.

## R5: How to make rows clickable

- **Decision**: `CommonDataTable` gets an optional function `itemLink`. Each cell contains a hidden marker with the address, and one listener on the table handles the clicks of all rows.
- **Rationale**: The table component of the library has no event for rows, but handles clicks on group rows in the same way. The marker does not depend on a visible link column.
- **Alternatives considered**: A link that covers the row: blocks text selection and the other controls. A patch of the library: more maintenance. `role="button"` or a tab stop for rows: hides the table structure from screen readers, and the real link already serves the keyboard.
