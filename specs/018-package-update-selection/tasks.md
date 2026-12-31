# Tasks: Approve Package Updates from the Table and Open Rows with a Click

**Input**: Design documents from `/specs/018-package-update-selection/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md), [contracts/package-update-state.md](./contracts/package-update-state.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

- [x] T001 Return `activeRequestState` in `apps/api/src/modules/package-updates/dto/package-update.dto.ts` and `package-updates.controller.ts`, extend `apps/api/src/modules/update-requests/update-requests.integration.spec.ts`, and add the field to `apps/web/app/types/api/resources.ts` and the test fixtures.
  - Depends on: None. Requirements: FR-008.
  - Acceptance: The answer matches `contracts/package-update-state.md` with an active, a finished, and without a request.

## Phase 3: User Story 1 - Approve several updates together (Priority: P1) 🎯 MVP

**Goal**: A selection is approved without leaving the table.

**Independent Test**: Select patch, minor, and major updates of two repositories and approve them.

- [x] T002 [US1] Divide a selection into requests in `apps/web/app/util/update-approval-plan.ts` with `update-approval-plan.spec.ts`.
  - Depends on: None. Requirements: FR-004.
  - Acceptance: The tests cover several repositories, individual major updates, two versions of one package, the limit of 200, and an empty selection.

- [x] T003 [US1] Add the selection in `apps/web/app/composables/app/update-selection.ts`, `selection-bar.vue`, and `approval-plan-dialog.vue`, use them in `table-page.vue`, and stay in the table after each approval, also in `approval-dialog.vue` (all in `apps/web/app/components/modules/updates/`). Add the texts to `apps/web/i18n/locales/*.json` and extend `apps/web/tests/e2e/update-requests.spec.ts`.
  - Depends on: T002. Requirements: FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, FR-013, FR-014.
  - Acceptance: The tests cover several repositories, a partial failure with a second try, a lost answer, a kept selection after a change of the page, and users without permission. Screenshots in light and dark mode at 1280 and 360 pixels are checked.

**Checkpoint**: Several updates are approved with one dialog.

## Phase 4: User Story 2 - Follow the progress in the table (Priority: P2)

**Goal**: The row shows the current state.

**Independent Test**: Approve an update, change its state on the server, and wait.

- [ ] T004 [US2] Show the state with its link and refresh the table and the recent approvals in `apps/web/app/components/modules/updates/table-page.vue`. Extend `apps/web/tests/e2e/update-requests.spec.ts`.
  - Depends on: T001, T003. Requirements: FR-008, FR-014.
  - Acceptance: The tests cover a changed state, a kept selection, a finished request, no requests without an active one or in the background, and a viewer.

**Checkpoint**: The table replaces most visits to the page of a request.

## Phase 5: User Story 3 - Open an item with a click on its row (Priority: P3)

**Goal**: A click on a free area of a row opens its item.

**Independent Test**: Click a free area of a row in each affected table, with and without a modifier key.

- [ ] T005 [US3] Handle clicks on rows with a marked link in `apps/web/app/composables/app/row-link.ts` and `apps/web/app/components/common/data-table/index.vue`. Mark the links in `modules/work-items/table-page.vue`, `modules/security-alerts/table-page.vue`, and `modules/updates/table-page.vue` below `apps/web/app/components/`, and in `apps/web/app/pages/repositories/index.vue`. Cover them in `apps/web/tests/e2e/row-links.spec.ts`.
  - Depends on: T004. Requirements: FR-009, FR-010, FR-011, FR-012.
  - Acceptance: The tests cover all five tables, controls, a text selection, Ctrl, Cmd, the middle button, groups, the keyboard, and rows without a page.

**Checkpoint**: All stories work together.

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T006 Describe the selection, the state, and the clicks in `docs/guide/package-updates.md` and `docs/guide/tables-search.md`, and adapt the guide texts of the page if they no longer match.
  - Depends on: T003, T004, T005. Requirements: All.
  - Acceptance: The text matches the behavior, and the documentation check passes.

- [ ] T007 Run `specs/018-package-update-selection/quickstart.md` with the complete browser suite and add one Changeset (`minor` for `ezrepo`) in `.changeset/`.
  - Depends on: T001, T002, T003, T004, T005, T006. Requirements: All.
  - Acceptance: All listed checks pass. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002 → T003 → T004 → T005 → T006 → T007. T001 and T002 are independent of each other, but each task is one commit on the same branch.

## Implementation Strategy

T003 already saves the way back to the table. T004 adds the progress, and T005 is independent of the approvals except for the link in the table of updates.
