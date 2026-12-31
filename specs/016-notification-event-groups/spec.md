# Feature Specification: Groups for the Events of a Notification Channel

**Feature Branch**: `claude/compassionate-ptolemy-js6wg7`

**Created**: 2026-12-31

**Status**: Draft

**Input**: [Issue #325](https://github.com/tobiaswaelde/ezrepo/issues/325): "Group the events of a notification channel and select a whole group"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Find events by area (Priority: P1)

An administrator opens the dialog of a channel and sees the events under headings such as **Pull requests** and **Security alerts**.

**Why this priority**: The groups are the basis for selecting a whole area, and they already make the long list readable.

**Independent Test**: Open the dialog for a new channel and compare the headings and their events with the table in the requirements.

**Acceptance Scenarios**:

1. **Given** the dialog, **When** it opens, **Then** every event appears exactly once, below the heading of its area.
2. **Given** any supported language, **When** the dialog opens, **Then** all headings are translated.
3. **Given** a width of 360 px, **When** the dialog opens, **Then** nothing is cut off and nothing scrolls sideways.

### User Story 2 - Select a whole area (Priority: P2)

An administrator selects or clears all events of an area with one checkbox.

**Why this priority**: This saves the clicks that the issue describes.

**Independent Test**: Select a group, clear one of its events, and use the checkbox of the group again.

**Acceptance Scenarios**:

1. **Given** a group without selected events, **When** the user selects its checkbox, **Then** all of its events are selected.
2. **Given** a group with some selected events, **When** the dialog shows it, **Then** its checkbox has the mixed state, and selecting it selects the remaining events.
3. **Given** a group with only selected events, **When** the user selects its checkbox, **Then** all of its events are cleared.
4. **Given** an event with filters, **When** the user selects its whole group, **Then** the filters stay unchanged.
5. **Given** an existing channel, **When** the user edits it, **Then** each checkbox shows the state that matches the saved events.
6. **Given** a keyboard or a screen reader, **When** the user reaches the checkbox of a group, **Then** it can be changed with the space key, and its name and state are announced.

### Edge Cases

- A user clears a group and selects it again before saving. The filters entered before are still there, as they are today for a single event.
- A future event type without a group must be noticed during development, and not disappear from the dialog.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Every event type MUST belong to exactly one of these groups:

  | Group           | Events                                                |
  | --------------- | ----------------------------------------------------- |
  | Workflow runs   | Workflow succeeded, failed, recovered                 |
  | Pull requests   | Opened, closed, reopened, merged                      |
  | Issues          | Opened, closed, reopened                              |
  | Security alerts | Dependency, code scanning, and secret scanning alerts |
  | Package updates | New version, decision needed, completed               |
  | Inbox           | Decision needed, status changed                       |

- **FR-002**: Each group MUST have a checkbox that selects all of its events, or clears them if all are selected.
- **FR-003**: The checkbox MUST show the mixed state if only some events of the group are selected.
- **FR-004**: Selecting or clearing a group MUST NOT change the filters of its events.
- **FR-005**: The filters MUST stay available for each selected event.
- **FR-006**: The groups MUST work with the keyboard and announce their name and state to screen readers.
- **FR-007**: The saved data of a channel MUST NOT change.
- **FR-008**: All texts MUST exist in all supported languages.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: All events of one area are selected with one click instead of up to six.
- **SC-002**: Saving an unchanged channel sends the same events and filters as before.

## Assumptions

- The groups are always open. A closed group would hide which events and filters are active.
- The order of the groups follows the table above, and the order of the events does not change.
