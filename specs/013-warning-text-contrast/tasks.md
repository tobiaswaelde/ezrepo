# Tasks: Readable Warning Text in Light Mode

**Input**: Design documents from `/specs/013-warning-text-contrast/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Read warnings in light mode (Priority: P1) 🎯 MVP

**Goal**: One central color makes all warning texts readable.

**Independent Test**: Measure the contrast of warning texts and icons on pages with alerts, badges, buttons, and hints.

- [x] T001 [US1] Define a text color for warnings in `apps/web/app/assets/css/main.css`, and add `apps/web/tests/e2e/warning-contrast.spec.ts`.
  - Depends on: None. Requirements: FR-001, FR-002, FR-003, FR-004, FR-005.
  - Acceptance: The test measures the rendered colors on pages with an alert, badges, a button, and hints. It requires 4.5:1 for text and 3:1 for icons in both modes, and that the text color in dark mode is still the warning color. It fails without the change. Screenshots in both modes are checked.

**Checkpoint**: All warnings with a light background are readable.

## Phase 4: User Story 2 - Read the notice about missing provider accounts (Priority: P2)

**Goal**: The notice uses the common warning style.

**Independent Test**: Open the dialog without an enabled provider account in light mode.

- [x] T002 [US2] Use `variant="subtle"` and the icon `i-lucide-triangle-alert` for the notice in `apps/web/app/components/modules/repositories/add-dialog.vue`, and extend `apps/web/tests/e2e/warning-contrast.spec.ts`.
  - Depends on: T001. Requirements: FR-001, FR-005, FR-006.
  - Acceptance: The test opens the dialog and measures the notice in both modes. No component uses a solid warning style anymore.

**Checkpoint**: The feature is releasable.

## Phase 5: Polish & Cross-Cutting Concerns

- [ ] T003 Run `specs/013-warning-text-contrast/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/`.
  - Depends on: T001, T002. Requirements: All.
  - Acceptance: All listed checks pass. `changeset status` lists the change. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002 → T003. There are no parallel tasks.

## Implementation Strategy

T001 fixes all warnings with a light background. T002 fixes the remaining solid one.
