# Feature Specification: Working Browser Push Notifications

**Feature Branch**: `301-browser-push-notifications-do-not-work`

**Created**: 2026-12-30

**Status**: Approved

**Input**: [Issue #301](https://github.com/tobiaswaelde/ezrepo/issues/301): "Browser push notifications do not work"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Know why browser push is unavailable (Priority: P1)

An administrator opens the notifications page, sees which configuration is missing, and finds the instructions. Other users see what they can do.

**Why this priority**: The reported installation shows a disabled button without any reason. Nothing else works before this is solved.

**Independent Test**: Open the page without VAPID keys, with a failed status request, over HTTP, and in a browser without push support.

**Acceptance Scenarios**:

1. **Given** no VAPID keys, **When** an administrator opens the page, **Then** it names the three missing variables and links to the instructions.
2. **Given** no VAPID keys, **When** another user opens the page, **Then** it asks the user to contact an administrator.
3. **Given** a failed status request, **When** a user opens the page, **Then** it says that the status could not be loaded, and not that push is unavailable.
4. **Given** configured push and an HTTP address, **When** a user opens the page, **Then** it says that HTTPS is needed.
5. **Given** a browser without push support, **When** a user opens the page, **Then** it says that the browser does not support push.

### User Story 2 - Get honest delivery results (Priority: P2)

An administrator sends a test and learns whether a device was reached. The log of the API names the status code of a failure.

**Why this priority**: A test that reports success without any reached device hides every other problem.

**Independent Test**: Send to subscriptions that the push service accepts, reports as expired, or rejects.

**Acceptance Scenarios**:

1. **Given** only expired subscriptions, **When** a test or an event is sent, **Then** the delivery is not marked as delivered, and the attempt names the reason.
2. **Given** an expired and a working subscription, **When** a message is sent, **Then** it counts as delivered, and the expired subscription is removed.
3. **Given** a push service that answers 403, **When** a message is sent, **Then** the log and the attempt contain the status code, but no endpoint, key, or response.

### User Story 3 - Enable a device reliably (Priority: P3)

A user enables a device, and the page shows it as enabled only if messages can arrive.

**Why this priority**: The browser can keep a subscription that the server does not know or that belongs to an old key.

**Independent Test**: Enable a device after the server lost its record, after a change of the VAPID keys, and with a denied permission.

**Acceptance Scenarios**:

1. **Given** a browser subscription that the server does not know for this user, **When** the page opens, **Then** the device is shown as not enabled, and enabling it creates a new subscription.
2. **Given** a subscription with an old VAPID key, **When** the user enables the device, **Then** the old subscription is replaced without clearing browser data.
3. **Given** a denied permission, **When** the user enables the device, **Then** the page says that the browser blocks notifications and how to allow them.
4. **Given** a service worker that is still starting, **When** the user enables the device, **Then** the page waits until it is active.

### User Story 4 - See and open a notification (Priority: P4)

A user gets a notification with title and text and opens the linked page with a click.

**Why this priority**: This is the purpose of the feature, and nothing tests it yet.

**Independent Test**: Deliver a push message to the production build in a real browser and click the notification.

**Acceptance Scenarios**:

1. **Given** an active service worker, **When** a push message arrives, **Then** the notification shows the title, the text, and the icon.
2. **Given** a shown notification, **When** the user clicks it, **Then** an open tab with the page gets the focus, or a new one opens.

### Edge Cases

- Several users share one browser. The subscription of the previous user is replaced when the next user enables the device, so nobody receives messages of the other one.
- A device was reached, and its subscription is removed before the retry for another device. The delivery still counts as reached.
- A recipient without any device lets the first attempt fail, as before.
- The user closes the permission request without an answer. The page shows no error, because the user can try again.
- The service worker cannot be installed. Enabling stops with an error instead of loading forever.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The page MUST tell apart missing configuration, failed status request, insecure connection, and missing browser support.
- **FR-002**: Administrators MUST see the names of the missing variables and a link to the documentation. Other users MUST NOT see the names.
- **FR-003**: A subscription that the push service reports as expired MUST be removed and MUST NOT count as reached.
- **FR-004**: A delivery MUST count as delivered only if at least one device was reached.
- **FR-005**: The API MUST log the status code of a failed push.
- **FR-006**: Logs and stored errors MUST NOT contain endpoints, keys, or responses of the push service.
- **FR-007**: The page MUST show a device as enabled only if the server has its subscription for the current user and it uses the current key.
- **FR-008**: Enabling MUST replace a subscription that the server does not know for the current user or that uses another key.
- **FR-009**: Enabling MUST wait for an active service worker, but not without a limit.
- **FR-010**: A denied permission MUST have its own message.
- **FR-011**: The button MUST load until all requests have finished.
- **FR-012**: Tests MUST cover the `push` and `notificationclick` handlers in a browser with the production build.
- **FR-013**: The documentation MUST say that a channel sends to its selected recipients.
- **FR-014**: All texts MUST exist in all supported languages.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Each of the four reasons for an unavailable button has its own text.
- **SC-002**: No test or event is reported as delivered when no device was reached.
- **SC-003**: After new VAPID keys, one click enables the device again.

## Assumptions

- The affected installation cannot be checked from here. The most likely cause, missing VAPID keys, is reproduced with a local API.
- The API does not start with only some of the three variables, so the page can always name all of them.
- Notifications stay enabled for a user who signs out. This is not part of the issue.
