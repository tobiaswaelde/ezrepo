# Feature Specification: Correct canManage After Changing a Notification Channel

**Feature Branch**: `294-creating-or-updating-a-notification-channel-returns-canmanage-false-for-administrators`

**Created**: 2026-12-30

**Status**: Approved

**Input**: [Issue #294](https://github.com/tobiaswaelde/ezrepo/issues/294): "Creating or updating a notification channel returns canManage: false for administrators"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Read the right permission after a change (Priority: P1)

An administrator creates or updates a notification channel through the API. The answer says that this user can manage the channel, like the lists do.

**Why this priority**: It is the only change of this feature.

**Independent Test**: Create, update, and list a channel as a system administrator and compare `canManage`.

**Acceptance Scenarios**:

1. **Given** a system administrator, **When** they create a channel, **Then** the answer contains `canManage: true`.
2. **Given** a system administrator, **When** they update a channel, **Then** the answer contains `canManage: true`.
3. **Given** a user without this role, **When** they list the channels, **Then** every channel contains `canManage: false`.

### Edge Cases

- Users without the role cannot create or update channels. They still get 403.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The answers of creating and updating a channel MUST contain the same `canManage` value as the lists.
- **FR-002**: The value MUST depend on the role of the caller.
- **FR-003**: The value MUST NOT have a silent default that can be wrong.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: `canManage` is identical in all four endpoints that return channels.

## Assumptions

- Only system administrators can manage channels. This rule does not change.
