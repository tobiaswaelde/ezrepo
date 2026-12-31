# Feature Specification: Hint That the Operating System Can Block Browser Push

**Feature Branch**: `claude/compassionate-ptolemy-js6wg7`

**Created**: 2026-12-31

**Status**: Draft

**Input**: [Issue #326](https://github.com/tobiaswaelde/ezrepo/issues/326): "Explain that the operating system can block browser push"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Learn the possible cause in ezRepo (Priority: P1)

A test or an event fails because the subscriptions have expired. The application names the settings of the operating system as a possible cause.

**Why this priority**: Today the message leads to enabling the device again, which does not help in this case.

**Independent Test**: Send a test to a channel whose subscriptions have expired, and open the details of the delivery.

**Acceptance Scenarios**:

1. **Given** only expired subscriptions, **When** an administrator sends a test, **Then** the message about the failure says that the subscriptions have expired, and that the operating system may block notifications of the browser.
2. **Given** such a delivery, **When** an administrator opens its details, **Then** the attempt shows the same text.
3. **Given** a browser that can use push, **When** a user sees the button **Enable on this device**, **Then** a hint next to it says that the operating system must allow notifications of the browser as well.
4. **Given** any supported language, **When** one of these texts appears, **Then** it is translated.

### User Story 2 - Find the solution in the documentation (Priority: P2)

A user looks up the message and finds where macOS and Windows allow notifications.

**Why this priority**: The path through the settings is too long for the application.

**Independent Test**: Follow the documentation from the message to the setting on macOS and Windows.

**Acceptance Scenarios**:

1. **Given** the list of problems, **When** a user looks for a subscription that expires again right after it was enabled, **Then** the list names the setting for macOS and Windows, Focus and Do not disturb, and the step to enable the device again.
2. **Given** the setup steps, **When** a user allows notifications in the browser, **Then** the same step mentions the operating system.

### Edge Cases

- One of several recipients was reached. The delivery counts as delivered, so no hint appears, as before.
- The device is already enabled. The hint next to the button stays visible, because the operating system can block notifications at any time.
- Push is unavailable for another reason. Only that reason appears, because the hint would distract from it.
- Older deliveries contain the general message as final error. They stay unchanged, but their attempts show the new text.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The application MUST show the hint when all subscriptions of the recipients have expired, in the message about a failed test and in the details of the delivery.
- **FR-002**: The application MUST show a short hint next to the button **Enable on this device** when push can be used.
- **FR-003**: Each text MUST name the setting as a possible cause only.
- **FR-004**: The final error of a delivery MUST say that all subscriptions have expired, if this is the only reason.
- **FR-005**: Stored errors and logs MUST NOT contain endpoints or keys.
- **FR-006**: The documentation MUST describe the case and the solution for macOS and Windows, and mention the setting in the setup steps.
- **FR-007**: All texts of the application MUST exist in all supported languages.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A user whose operating system blocks notifications finds the setting from the message of the first failed test, without reading a log.
- **SC-002**: No text claims that the operating system is the cause.

## Assumptions

- A web page cannot read the setting of the operating system, so the hint does not depend on it.
- The behavior of Chrome was observed in the issue and cannot be reproduced here. The texts therefore describe a possibility.
- The message for a missing subscription stays unchanged, because it is not part of the issue.
