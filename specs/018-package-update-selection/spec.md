# Feature Specification: Approve Package Updates from the Table and Open Rows with a Click

**Feature Branch**: `claude/compassionate-ptolemy-js6wg7`

**Created**: 2026-12-31

**Status**: Draft

**Input**: [Issue #327](https://github.com/tobiaswaelde/ezrepo/issues/327): "Approve several package updates from the table, show their progress, and open items by clicking a row"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Approve several updates together (Priority: P1)

A manager selects updates in the table, also across repositories, checks which pull requests will be created, and approves them at once.

**Why this priority**: Going back to the table after each approval costs the most time.

**Independent Test**: Select patch, minor, and major updates of two repositories and approve them.

**Acceptance Scenarios**:

1. **Given** updates that the user can approve, **When** the table opens, **Then** each of them has a checkbox. Updates in progress or in other repositories have none.
2. **Given** selected updates, **When** the user looks at the table, **Then** a bar shows their number, the action, and a way to clear the selection.
3. **Given** a selection, **When** the user opens the dialog, **Then** it lists each planned pull request with its repository and updates: one for the patch and minor updates of each repository, and one for each major update.
4. **Given** a confirmed dialog, **When** all approvals succeed, **Then** the dialog closes, the selection is empty, and the table stays open and shows the new state.
5. **Given** a confirmed dialog, **When** a part of the approvals fails, **Then** the successful ones stay approved, and the dialog shows the others with an error message. They stay selected, and the user can try again.
6. **Given** a selection, **When** the user changes the page, the filter, or the grouping, **Then** the selection stays.

### User Story 2 - Follow the progress in the table (Priority: P2)

A user sees the state of each approved update in its row, and it changes without a reload.

**Why this priority**: Without it, staying in the table would hide what happens after the approval.

**Independent Test**: Approve an update, change its state on the server, and wait.

**Acceptance Scenarios**:

1. **Given** an update with an active request, **When** the table shows it, **Then** the row names the state, for example **Checks running**, and links to the request.
2. **Given** an open table with an active request, **When** the state changes, **Then** the row shows the new state within 20 seconds and keeps the scroll position, the open groups, and the selection.
3. **Given** no active request, or a tab in the background, **When** time passes, **Then** the table sends no further requests.
4. **Given** a user who cannot approve updates, **When** the table shows an active request, **Then** the user sees the same state.

### User Story 3 - Open an item with a click on its row (Priority: P3)

A user clicks anywhere on a row to open its item.

**Why this priority**: This is a convenience for all tables and independent of the approvals.

**Independent Test**: Click a free area of a row in each affected table, with and without a modifier key.

**Acceptance Scenarios**:

1. **Given** a table whose items have a page in ezRepo, **When** the user clicks a free area of a row, **Then** the page of the item opens.
2. **Given** a button, link, checkbox, or menu in the row, **When** the user clicks it, **Then** only its own action happens.
3. **Given** selected text in a row, **When** the user releases the mouse button, **Then** no page opens.
4. **Given** a row, **When** the user clicks it with Ctrl or Cmd, or with the middle mouse button, **Then** its page opens in a new tab.
5. **Given** a keyboard or a screen reader, **When** the user moves through the table, **Then** the link in the row works as before, and the row adds no further stop.
6. **Given** a row without a page in ezRepo, **When** the user clicks it, **Then** nothing happens, and the cursor does not suggest a click.

### Edge Cases

- Two new versions of the same package in the same file, for example 1.0.1 and 2.0.0. Only one of them can be selected, because both pull requests would change the same line. Selecting one clears the other.
- A selected update is approved by somebody else. It leaves the selection with the next refresh.
- The answer to an approval gets lost. The table is loaded again, so an update that was approved after all leaves the selection instead of being approved twice.
- More than 200 patch and minor updates of one repository. They are divided into several pull requests, because one request may contain at most 200.
- A finished update leaves the table, as before. A canceled one can be approved again.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Updates that the user can approve MUST have a checkbox, and the table MUST offer one checkbox for all shown updates.
- **FR-002**: The selection MUST stay when the page, the filters, the sorting, or the grouping changes.
- **FR-003**: A bar MUST show the number of selected updates, the action, and a way to clear the selection.
- **FR-004**: The dialog MUST show each planned pull request before the approval, and which of them need a second confirmation.
- **FR-005**: A failed approval MUST NOT stop or undo the others.
- **FR-006**: Failed updates MUST stay selected and show an error message.
- **FR-007**: After each approval, also of a single update or an existing bundle, the table MUST stay open.
- **FR-008**: The table MUST show the state of each active request and refresh it while at least one is active and the page is visible.
- **FR-009**: A click on a row MUST open its item in the tables of issues, pull requests, security alerts, and repositories, and of package updates with an active request.
- **FR-010**: Controls and text selection in a row MUST keep their behavior.
- **FR-011**: Ctrl, Cmd, and the middle mouse button MUST open a new tab.
- **FR-012**: The link in the row MUST stay, and the row MUST NOT become a further stop for the keyboard.
- **FR-013**: The server MUST check each approval as before. The selection in the browser is no permission.
- **FR-014**: All texts MUST exist in all supported languages.

### Key Entities

- **Planned request**: Updates that become one pull request. It belongs to one repository and contains either patch and minor updates or exactly one major update.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Ten updates in three repositories are approved with one dialog and without leaving the table.
- **SC-002**: A changed state is visible within 20 seconds without an action of the user.
- **SC-003**: In every affected table, a click on a free area of a row opens the same page as its link.

## Assumptions

- An update without an active request has no page in ezRepo, so its row has no click action.
- Rows with only a dialog, such as notification channels and deliveries, and rows with only a link to the provider, such as workflow runs, stay without a click action.
- The button **Approve patch and minor updates** stays. It selects all updates of one repository, including those on other pages.
