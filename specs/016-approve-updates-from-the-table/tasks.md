# Tasks: Approve Updates from the Table

**Input**: Design documents from `/specs/016-approve-updates-from-the-table/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

- [x] T001 [US2] Return `activeRequestState` in `apps/api/src/modules/package-updates` and add it to `apps/web/app/types/api/resources.ts`.
  - Depends on: None. Requirements: FR-006.
  - Acceptance: The integration test reads the state as a viewer, and null without an active request.

## Phase 3: User Story 3 - Open an item by clicking its row (Priority: P2)

- [x] T002 [US3] Add `itemLink` to `apps/web/app/components/common/data-table/index.vue` and set it in the tables of repositories, work items, and security alerts.
  - Depends on: None. Requirements: FR-008, FR-009.
  - Acceptance: Browser tests cover all four tables with items, new tabs, controls, selected text, group rows, and rows without a page.

## Phase 4: User Stories 1 and 2 - Approve and follow updates in the table (Priority: P1) 🎯 MVP

- [ ] T003 [US1] Add the selection, the bar, and the split approval to `apps/web/app/components/modules/updates`, stay in the table after an approval, and add the texts to all locale files.
  - Depends on: T001. Requirements: FR-001 to FR-005, FR-010.
  - Acceptance: Unit tests cover the split. Browser tests cover several repositories, a partial failure, two versions of a package, and users without permission.
- [ ] T004 [US2] Show the state in the row and refresh it while a request is active.
  - Depends on: T001 to T003. Requirements: FR-007, FR-008.
  - Acceptance: Browser tests cover a changed state, a finished update, and no requests without an active update.

## Phase 5: Polish & Cross-Cutting Concerns

- [ ] T005 Update `docs/guide`, run `specs/016-approve-updates-from-the-table/quickstart.md`, and add one Changeset.
  - Depends on: T001 to T004. Requirements: All.
  - Acceptance: All listed checks pass. Screenshots in light and dark mode at 1440 and 390 pixels are checked. Checks that could not run are reported.

## Dependencies & Execution Order

T001 and T002 are independent. T003 follows T001, T004 follows T003, and T005 is last.

## Implementation Strategy

T001 and T002 are small and complete on their own. T003 and T004 are released together.
