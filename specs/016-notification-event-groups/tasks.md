# Tasks: Groups for the Events of a Notification Channel

**Input**: Design documents from `/specs/016-notification-event-groups/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Find events by area (Priority: P1) 🎯 MVP

**Goal**: The events appear below the heading of their area.

**Independent Test**: Open the dialog for a new channel and compare the headings and events with the specification.

- [x] T001 [US1] Define the groups in `apps/web/app/util/notification-event-groups.ts`, move the section with the events from `apps/web/app/components/modules/notifications/channel-dialog.vue` to `channel-events.vue` in the same folder, and add the headings to `apps/web/i18n/locales/*.json`. Cover the assignment in `apps/web/app/util/notification-event-groups.spec.ts` and the headings in `apps/web/tests/e2e/notifications.spec.ts`.
  - Depends on: None. Requirements: FR-001, FR-005, FR-007, FR-008.
  - Acceptance: Every event appears once, and a type check fails for an event without a group. Saving an unchanged channel sends the same events and filters.

**Checkpoint**: The list is readable, and nothing else has changed.

## Phase 4: User Story 2 - Select a whole area (Priority: P2)

**Goal**: One checkbox selects or clears a group.

**Independent Test**: Select a group, clear one of its events, and use the checkbox of the group again.

- [x] T002 [US2] Add the checkbox of each group in `apps/web/app/components/modules/notifications/channel-events.vue`, extend `apps/web/tests/e2e/notifications.spec.ts`, and describe it in `docs/notifications.md`.
  - Depends on: T001. Requirements: FR-002, FR-003, FR-004, FR-006.
  - Acceptance: The tests cover selecting, clearing, the mixed state, kept filters, an existing channel, the space key, and a width of 360 px. Screenshots in light and dark mode at 1280 and 360 pixels are checked.

**Checkpoint**: The feature is releasable.

## Phase 5: Polish & Cross-Cutting Concerns

- [ ] T003 Run `specs/016-notification-event-groups/quickstart.md` and add one Changeset (`minor` for `ezrepo`) in `.changeset/`.
  - Depends on: T001, T002. Requirements: All.
  - Acceptance: All listed checks pass. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002 → T003. There are no parallel tasks.

## Implementation Strategy

T001 changes only the structure. T002 adds the behavior.
