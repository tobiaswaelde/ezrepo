# Tasks: Find Add Actions by the Name of Their Button

**Input**: Design documents from `/specs/012-search-add-actions/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Find an action by its name on the page (Priority: P1) 🎯 MVP

**Goal**: The search knows every name that the application uses for an add action.

**Independent Test**: Enter the text of the button and the title of the dialog for all three add actions.

- [x] T001 [US1] Use the text of the button for the repository action and add the names of the button and the dialog as search terms in `apps/web/app/composables/app/command-palette.ts` and `apps/web/app/components/layout/command-palette.vue`. Remove `commandPalette.addRepository` from `apps/web/i18n/locales/*.json`, and extend `apps/web/tests/e2e/command-palette.spec.ts`.
  - Depends on: None. Requirements: FR-001, FR-002, FR-003, FR-004.
  - Acceptance: Tests find each of the three actions by its own name, the name of its button, and the title of its dialog, in English and in one other language where the names differ. Viewers still see none of them.

**Checkpoint**: The feature is releasable.

## Phase 4: Polish & Cross-Cutting Concerns

- [ ] T002 Run `specs/012-search-add-actions/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/`.
  - Depends on: T001. Requirements: All.
  - Acceptance: All listed checks pass. `changeset status` lists the change. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002. There are no parallel tasks.

## Implementation Strategy

One increment that is complete with T001.
