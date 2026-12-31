# Research: Approve Package Updates from the Table and Open Rows with a Click

## R1: One request per planned pull request

- **Decision**: The web application divides the selection and calls the existing `POST /update-requests` once per planned pull request, one after the other.
- **Rationale**: The API already enforces the rules and the permission for each request. Each call succeeds or fails on its own, which is the required behavior for partial failures.
- **Alternatives considered**: A new endpoint for several requests: needs its own format for partial results and duplicates the rules.

## R2: Rules for the division

- **Finding**: Besides one repository and individual major updates, the API rejects two versions of the same package in the same file, and more than 200 updates.
- **Decision**: A pure function in `apps/web/app/util/update-approval-plan.ts` divides the selection. Selecting a version clears another version of the same package, file, and current version. The checkbox for all prefers a version that is already selected, then patch or minor over major.
- **Rationale**: Without this, the first pull request would make the other one invalid.

## R3: Selection across pages

- **Decision**: The selection keeps the updates themselves and not only their identifiers.
- **Rationale**: The dialog has to show updates that are not loaded at the moment. After each refresh, updates with an active request leave the selection.

## R4: State in the table

- **Finding**: The list contains only `activeRequestId`. The list of recent approvals contains the state, but only for five requests.
- **Decision**: The API adds `activeRequestState`. See [the contract](./contracts/package-update-state.md).
- **Alternatives considered**: Load the active requests separately and join them in the browser: a second list with its own pages for one field.
- **Decision**: The state replaces the text of the button **View progress** in the column with the actions, which stays visible on small screens.

## R5: Refresh

- **Decision**: Reload the table and the recent approvals every 15 seconds while an update in the table or a recent approval is active and the page is visible.
- **Rationale**: The page of a request uses the same interval. `reload` keeps groups, scroll position, and rows. There is no event channel for update requests, and a new one would be a separate feature.

## R6: Click on a row

- **Finding**: `QTableGrouped` offers no event for rows, but handles clicks on its group rows with one listener on the table.
- **Decision**: `CommonDataTable` does the same for rows whose link is marked with `data-row-link`. A normal click triggers this link, so the router and its guards work as before. Ctrl, Cmd, and the middle button open the address of the link in a new tab.
- **Rationale**: The link stays the only source of the address, also for the keyboard. A table opts in with one attribute, and rows without the link need no exception.
- **Details**: Clicks on controls and labels, handled events, and a text selection are ignored. Pressing the middle button on such a row must not start the automatic scrolling of the browser. The cursor changes only for rows with a marked link.
- **Alternatives considered**: Stretch the link over the row with CSS: prevents selecting text and does not work reliably for rows with pinned cells. Patch Query Kit: more to maintain.

## R7: Leading column

- **Finding**: `QTableGrouped` has a slot for a leading cell, but evaluates only once whether it exists. The permission to approve is loaded later.
- **Decision**: The table is rendered again with a `key` when the permission is known. The state of the table lives outside of it, so nothing is loaded twice.

## R8: Existing dialogs

- **Decision**: One dialog shows the plan for a selection and for a single update. The dialog for all patch and minor updates of a repository stays. None of them leaves the table anymore.
- **Finding**: The guide for the page points to the button of this dialog.
