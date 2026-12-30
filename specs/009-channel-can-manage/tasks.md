# Tasks: Correct canManage After Changing a Notification Channel

**Input**: Design documents from `/specs/009-channel-can-manage/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Read the right permission after a change (Priority: P1) 🎯 MVP

**Goal**: All answers contain the same value for the same user.

**Independent Test**: Create, update, and list a channel as a system administrator and compare `canManage`.

- [x] T001 [US1] Pass the permission of the caller in `create`, `update`, and `list` of `apps/api/src/modules/notifications/notifications.controller.ts`, require it in `apps/api/src/modules/notifications/dto/notification-channel.dto.ts`, and add `apps/api/src/modules/notifications/notifications.controller.spec.ts`.
  - Depends on: None. Requirements: FR-001, FR-002, FR-003.
  - Acceptance: Tests show `true` for administrators after creating, updating, and listing, and `false` for viewers in the list. The type check rejects a call without the permission.

**Checkpoint**: The feature is releasable.

## Phase 4: Polish & Cross-Cutting Concerns

- [ ] T002 Run `specs/009-channel-can-manage/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/`.
  - Depends on: T001. Requirements: All.
  - Acceptance: All listed checks pass. `changeset status` lists the change. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002. There are no parallel tasks.

## Implementation Strategy

One increment that is complete with T001.
