# Tasks: Working Browser Push Notifications

**Input**: Design documents from `/specs/015-browser-push-notifications/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Know why browser push is unavailable (Priority: P1) 🎯 MVP

**Goal**: Each reason for an unavailable button is visible.

**Independent Test**: Open the page without VAPID keys, with a failed status request, over HTTP, and in a browser without push support.

- [ ] T001 [US1] Show the state in `apps/web/app/components/modules/notifications/browser-push-card.vue`, determine it in `apps/web/app/composables/app/browser-push.ts`, add the texts to all locale files, and cover it in `apps/web/tests/e2e/browser-push.spec.ts`.
  - Depends on: None. Requirements: FR-001, FR-002, FR-014.
  - Acceptance: The tests cover all four reasons and the normal state for administrators and other users. Screenshots in light and dark mode at 1280 and 360 pixels are checked.

**Checkpoint**: Administrators can configure push without reading the code.

## Phase 4: User Story 2 - Get honest delivery results (Priority: P2)

**Goal**: A delivery counts only when a device was reached.

**Independent Test**: Send to subscriptions that the push service accepts, reports as expired, or rejects.

- [ ] T002 [US2] Report expired subscriptions as not delivered and log the status code in `apps/api/src/modules/notifications/browser-push.service.ts`, require one reached device in `apps/api/src/modules/notifications/notification-delivery.service.ts`, and extend both specs.
  - Depends on: None. Requirements: FR-003, FR-004, FR-005, FR-006.
  - Acceptance: The tests cover accepted, expired, rejected, and unreachable push services, mixed results, and retries after a device was reached. They check that no secret is logged.

- [ ] T003 [US2] Return the endpoint hashes of the current user in `apps/api/src/modules/notifications/browser-push.service.ts` and `dto/browser-push.dto.ts`, and update `apps/web/app/types/api/resources.ts` with the test fixtures.
  - Depends on: None. Requirements: FR-007.
  - Acceptance: The status contains only the hashes of the current user. The API specs, lint, and typecheck pass.

**Checkpoint**: The delivery history can be trusted.

## Phase 5: User Story 3 - Enable a device reliably (Priority: P3)

**Goal**: The state on the page matches the server.

**Independent Test**: Enable a device after the server lost its record, after a change of the VAPID keys, and with a denied permission.

- [ ] T004 [US3] Compare the subscription with the server and the current key, replace it when needed, wait for the active service worker, and tell apart denied permission and other errors in `apps/web/app/composables/app/browser-push.ts`. Extend `apps/web/tests/e2e/browser-push.spec.ts`.
  - Depends on: T003. Requirements: FR-007, FR-008, FR-009, FR-010, FR-011.
  - Acceptance: The tests cover an unknown subscription, a changed key, a denied permission, a failed request, a starting service worker, and disabling.

**Checkpoint**: Users can enable and repair a device on their own.

## Phase 6: User Story 4 - See and open a notification (Priority: P4)

**Goal**: The handlers of the service worker are tested.

**Independent Test**: Deliver a push message to the production build in a real browser and click the notification.

- [ ] T005 [US4] Cover the `push` and `notificationclick` handlers of `apps/web/public/notification-sw.js` in `apps/web/tests/pwa/notifications.spec.ts` with the production build.
  - Depends on: None. Requirements: FR-012.
  - Acceptance: A push message shows the notification in Chromium. A click focuses an open page or opens a new one.

- [ ] T006 [US4] Correct the recipients and describe the setup, the states, and typical failures in `docs/notifications.md` and `docs/troubleshooting.md`.
  - Depends on: T001, T004. Requirements: FR-013.
  - Acceptance: The text matches the behavior, names HTTPS and the recreation of the container, and the documentation check passes.

**Checkpoint**: The feature is releasable.

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T007 Run `specs/015-browser-push-notifications/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/`.
  - Depends on: T001, T002, T003, T004, T005, T006. Requirements: All.
  - Acceptance: All listed checks pass. `changeset status` lists the change. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002 → T003 → T004 → T005 → T006 → T007. There are no parallel tasks.

## Implementation Strategy

T002 and T003 prepare the API. T001 and T004 change the page. T005 is independent, and T006 describes the result.
