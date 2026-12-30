# Feature Specification: Keep the Page While ezRepo Is Unavailable

**Feature Branch**: `291-rate-limit-429-while-loading-a-page-sends-signed-in-users-to-the-sign-in-page`

**Created**: 2026-12-30

**Status**: Approved

**Input**: [Issue #291](https://github.com/tobiaswaelde/ezrepo/issues/291): "Rate limit (429) while loading a page sends signed-in users to the sign-in page"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Stay on the page during a short failure (Priority: P1)

A signed-in user opens a page while the API cannot answer. The user sees that ezRepo is temporarily unavailable, tries again, and gets the opened page.

**Why this priority**: Today the user looks signed out and loses the opened address.

**Independent Test**: Let the request for the current user fail with 429, open a page, let it succeed, and try again.

**Acceptance Scenarios**:

1. **Given** a valid session, **When** the request for the current user fails with 429, a server error, or without an answer, **Then** the address stays and the page says that ezRepo is temporarily unavailable.
2. **Given** the message is shown, **When** the user tries again while the API still fails, **Then** the button loads until the answer arrives and the message stays.
3. **Given** the message is shown, **When** the user tries again and the API answers, **Then** the opened page appears with its original address, including query and hash.
4. **Given** an expired session, **When** the API answers with 401, on the first load or when trying again, **Then** the sign-in page opens as before.
5. **Given** a page that only administrators or managers may open, **When** the user has too few permissions and the API answers again, **Then** the user gets to the dashboard as before, without seeing the page.

### User Story 2 - Understand the message and the limit (Priority: P2)

An operator finds in the documentation why the message appears and how many requests the API accepts.

**Why this priority**: The issue asks whether the limit fits the number of requests per page.

**Independent Test**: Read the troubleshooting page and compare it with a measurement against the real API.

**Acceptance Scenarios**:

1. **Given** the message appears, **When** an operator opens the troubleshooting page, **Then** it explains the possible causes and the request limit.

### Edge Cases

- The API fails for a signed-out user before it is known whether ezRepo is set up. The same message appears instead of an error page.
- The user opens the sign-in page while the session cannot be checked. The form stays available, so nobody is locked out.
- A missing database update also makes requests fail. Its banner still appears above the message.
- The browser is offline. This counts as a missing answer.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: A failure other than 401 while checking the session MUST NOT change the address of the page.
- **FR-002**: The page MUST say that ezRepo is temporarily unavailable, and MUST offer to try again.
- **FR-003**: The button MUST load until the check has finished.
- **FR-004**: After a successful check, the opened page MUST appear with its original address, and its access rules MUST apply before it is shown.
- **FR-005**: A 401 MUST still end the session and open the sign-in page.
- **FR-006**: While the message is shown, the application MUST NOT send the requests of the page or the sidebar.
- **FR-007**: The texts MUST exist in all supported languages.
- **FR-008**: The documentation MUST explain the message and the request limit.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: For 429, 500, and a missing answer, the address stays the same in all cases, and one click opens the page after the API answers again.

## Assumptions

- Automatic repetition is not needed. It would add requests while the limit is reached.
- The request limit stays at 120 requests per minute, because it applies to each endpoint. The research has the measurement.
