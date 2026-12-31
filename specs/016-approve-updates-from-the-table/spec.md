# Feature Specification: Approve Updates from the Table

**Feature Branch**: `327-approve-updates-from-the-table`

**Created**: 2026-12-31

**Status**: Approved

**Input**: [Issue #327](https://github.com/tobiaswaelde/ezrepo/issues/327): "Approve several package updates from the table, show their progress, and open items by clicking a row"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Approve several updates and stay in the table (Priority: P1)

A manager selects updates in the table, also of several repositories, sees which pull requests will be created, and approves them together. The table stays open.

**Why this priority**: Today every approval needs its own dialog and leaves the page.

**Independent Test**: Select patch, minor, and major updates of two repositories, approve them, and check the created requests and the address.

**Acceptance Scenarios**:

1. **Given** updates that the user can approve, **When** the user selects some of them, **Then** a bar shows their number and offers to approve them or to clear the selection.
2. **Given** a selection, **When** the user opens the approval, **Then** the dialog lists the pull requests: one for the patch and minor updates of each repository, and one for each major update.
3. **Given** the dialog, **When** the user approves, **Then** the address stays the same and the rows show the new state.
4. **Given** one of several approvals fails, **When** the others succeed, **Then** the dialog keeps only the failed updates with an error message, and they stay selected.
5. **Given** two offered versions of the same package, **When** the user selects the second one, **Then** it replaces the first one.
6. **Given** a user who cannot approve any update, **When** the table opens, **Then** it has no checkboxes.

### User Story 2 - Follow the progress in the table (Priority: P1)

A user sees the state of each approved update in its row, without opening another page or reloading.

**Why this priority**: Staying in the table only helps if it shows what happens next.

**Independent Test**: Open the table with an active update, change its state on the server, and wait for the next refresh.

**Acceptance Scenarios**:

1. **Given** an active update, **When** the table is open, **Then** the row shows its state, for example "Checks running", with a link to the details.
2. **Given** an active update, **When** its state changes, **Then** the row shows the new state within 15 seconds, and the page keeps its scroll position and selection.
3. **Given** a finished update, **When** the table refreshes, **Then** the row disappears, and the counters and the list of approved updates are current.
4. **Given** no active update or a hidden browser tab, **When** time passes, **Then** the page sends no repeated requests.

### User Story 3 - Open an item by clicking its row (Priority: P2)

A user clicks anywhere in a row to open its item, in every table whose items have a page in ezRepo.

**Why this priority**: The small link is easy to miss, but it already works.

**Independent Test**: Click a cell without a link in the tables of repositories, issues, pull requests, and security alerts.

**Acceptance Scenarios**:

1. **Given** a row with a page in ezRepo, **When** the user clicks a cell, **Then** that page opens.
2. **Given** the same row, **When** the user clicks with Ctrl or Cmd or with the middle button, **Then** the page opens in a new tab.
3. **Given** a button, link, or checkbox in the row, **When** the user clicks it, **Then** only its own action runs.
4. **Given** the user has just selected text in the row, **When** the mouse button is released, **Then** nothing opens.
5. **Given** a row without a page in ezRepo, **When** the user clicks it, **Then** nothing happens, and it does not look clickable.

### Edge Cases

- A selected update is approved by somebody else: it leaves the selection with the next refresh of its row.
- A selected update is no longer offered: it stays selected, because the table cannot tell this from a changed page or filter. Its approval fails with a message, and the other updates are approved.
- Selected updates on other pages of the table or outside of a changed filter stay selected. The bar shows their number.
- The column with the link is hidden: the row still opens the item.
- Group rows still open and close their group.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Rows of updates that the user can approve MUST have a checkbox, and the header MUST have one for all visible rows.
- **FR-002**: Before the approval, the dialog MUST show which pull requests will be created.
- **FR-003**: The updates MUST be split so that each request fits the existing rules: one repository, major updates alone, one version of each package.
- **FR-004**: A failed approval MUST NOT undo or hide successful ones, and its updates MUST stay selected.
- **FR-005**: An approval MUST NOT change the address.
- **FR-006**: The list of package updates MUST contain the state of the active request, only for updates that the caller may read.
- **FR-007**: The table MUST show this state and refresh it while a request is active and the browser tab is visible.
- **FR-008**: In every table with items that have a page in ezRepo, a click on a row MUST open the item as described in user story 3.
- **FR-009**: The links in the rows MUST remain for keyboards and screen readers.
- **FR-010**: All texts MUST exist in all supported languages, and the documentation MUST describe the behavior.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Approving any number of updates needs one dialog and no change of the page.
- **SC-002**: A changed state is visible in the table within 15 seconds after ezRepo knows it.

## Assumptions

- Approvals stay separate requests to the API. A common transaction over several repositories is not needed, because each request is independent.
- Rows whose only link opens the provider, for example workflow runs, do not get a click action, because an accidental click would leave ezRepo.
- The dialog for all patch and minor updates of one repository remains.
