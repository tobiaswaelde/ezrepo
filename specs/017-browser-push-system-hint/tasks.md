# Tasks: Hint That the Operating System Can Block Browser Push

**Input**: Design documents from `/specs/017-browser-push-system-hint/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Learn the possible cause in ezRepo (Priority: P1) 🎯 MVP

**Goal**: The application names the operating system as a possible cause.

**Independent Test**: Send a test to a channel whose subscriptions have expired, and open the details of the delivery.

- [ ] T001 [US1] Store the specific final error in `apps/api/src/modules/notifications/notification-delivery.service.ts` when expired subscriptions are the only reason, and extend `notification-delivery.service.spec.ts` in the same folder.
  - Depends on: None. Requirements: FR-004, FR-005.
  - Acceptance: The tests cover expired subscriptions only, expired and failed devices together, and one reached device. Attempts and retries do not change.

- [ ] T002 [US1] Translate the reason with the hint in `apps/web/app/util/notification-error.ts`, show it for a failed test in `apps/web/app/pages/notifications/index.vue`, add the hint to `apps/web/app/components/modules/notifications/browser-push-card.vue`, and add the texts to `apps/web/i18n/locales/*.json`. Extend `notification-error.spec.ts`, `apps/web/tests/e2e/browser-push.spec.ts`, and `apps/web/tests/e2e/notifications.spec.ts`.
  - Depends on: T001. Requirements: FR-001, FR-002, FR-003, FR-007.
  - Acceptance: The failed test and the details show the hint in English and German. The card shows it only when push can be used. Screenshots in light and dark mode at 1280 and 360 pixels are checked.

**Checkpoint**: Users see the possible cause without the documentation.

## Phase 4: User Story 2 - Find the solution in the documentation (Priority: P2)

**Goal**: The documentation leads to the setting.

**Independent Test**: Follow the documentation from the message to the setting on macOS and Windows.

- [ ] T003 [US2] Add the setting to the setup steps and the problems in `docs/notifications.md`, and adapt `docs/troubleshooting.md`.
  - Depends on: T002. Requirements: FR-003, FR-006.
  - Acceptance: macOS, Windows, Focus, and Do not disturb are named as possible causes, and the documentation check passes.

**Checkpoint**: The feature is releasable.

## Phase 5: Polish & Cross-Cutting Concerns

- [ ] T004 Run `specs/017-browser-push-system-hint/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/`.
  - Depends on: T001, T002, T003. Requirements: All.
  - Acceptance: All listed checks pass. The check on a real Mac is reported as open.

## Dependencies & Execution Order

T001 → T002 → T003 → T004. There are no parallel tasks.

## Implementation Strategy

The API provides the reason first, then the application and the documentation explain it.
