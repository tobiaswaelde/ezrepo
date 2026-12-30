# Feature Specification: Protect the Users and Provider Accounts Pages

**Feature Branch**: `292-users-and-provider-accounts-pages-open-for-users-without-the-administrator-role`

**Created**: 2026-12-30

**Status**: Approved

**Input**: [Issue #292](https://github.com/tobiaswaelde/ezrepo/issues/292): "Users and provider accounts pages open for users without the administrator role"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Return to the dashboard instead of an error page (Priority: P1)

A user without the role system administrator opens the address of an administration page. ezRepo shows the dashboard instead of a page that can never load.

**Why this priority**: It is the only change of this feature.

**Independent Test**: Open every administration page as a viewer, a manager, and an administrator.

**Acceptance Scenarios**:

1. **Given** a viewer or a manager, **When** they open `/admin/users` or `/admin/providers`, **Then** ezRepo opens the dashboard and requests no data of these pages.
2. **Given** a system administrator, **When** they open these pages, **Then** the pages work as before.
3. **Given** a viewer, **When** they open the address of a dialog on `/admin/providers`, **Then** ezRepo opens the dashboard without a dialog.

### Edge Cases

- The personal settings below `/admin/settings` stay available to every user.
- The API still checks the role itself. This feature only changes what the application shows.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: `/admin/users` and `/admin/providers` MUST open only for system administrators.
- **FR-002**: Other users MUST get to the dashboard, as on the other administration pages.
- **FR-003**: A test MUST cover every page that is restricted to administrators.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: No administration page shows an error to a user without the role.

## Assumptions

- A redirect without a message is the existing behavior of the other pages and is kept.
