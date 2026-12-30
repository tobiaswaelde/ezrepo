# Feature Specification: Find Add Actions by the Name of Their Button

**Feature Branch**: `300-search-does-not-find-add-repository`

**Created**: 2026-12-30

**Status**: Approved

**Input**: [Issue #300](https://github.com/tobiaswaelde/ezrepo/issues/300): "Search does not find "Add repository""

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Find an action by its name on the page (Priority: P1)

An administrator types the text of a button, such as "Add repository" or "Add channel", into the search and gets the action.

**Why this priority**: It is the only change of this feature.

**Independent Test**: Enter the text of the button and the title of the dialog for all three add actions.

**Acceptance Scenarios**:

1. **Given** the search, **When** an administrator types "Add repository", **Then** the action **Add repository** is shown.
2. **Given** the search, **When** an administrator types "Add repositories", the title of the dialog, **Then** the same action is shown.
3. **Given** the search, **When** an administrator types "Add channel" or "Add provider", **Then** the action for the channel or the provider account is shown.
4. **Given** another language, **When** an administrator types the text of the button in this language, **Then** the action is shown.

### Edge Cases

- Search terms are not shown in the list. The visible text stays short.
- A viewer does not find the actions, whatever the input is.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The search MUST find an add action by the text of its button.
- **FR-002**: The search MUST find an add action by the title of its dialog.
- **FR-003**: The action for repositories MUST be called "Add repository", like its button and as described in `specs/003-ui-consistency-guides/contracts/search-and-navbar.md`.
- **FR-004**: This MUST work in all supported languages.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: All three add actions are found by all names that the application uses for them.

## Assumptions

- The search still matches connected text. A tolerant search is not in scope.
