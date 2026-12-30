# Tasks: Accessible Name for the OIDC Switch

**Input**: Design documents from `/specs/011-oidc-switch-name/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Understand the switch with a screen reader (Priority: P1) 🎯 MVP

**Goal**: The visible text is connected to the switch.

**Independent Test**: Read the name and the description of the switch from the accessibility tree.

- [x] T001 [US1] Connect the label and the help text to the switch in `apps/web/app/components/modules/settings/oidc-card.vue`, and extend `apps/web/tests/e2e/oidc.spec.ts`.
  - Depends on: None. Requirements: FR-001, FR-002, FR-003.
  - Acceptance: The test finds the switch by its role and name, checks its description, and changes it by selecting the label. Screenshots in light and dark mode are checked at a wide and a narrow width.

**Checkpoint**: The feature is releasable.

## Phase 4: Polish & Cross-Cutting Concerns

- [x] T002 Run `specs/011-oidc-switch-name/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/`.
  - Depends on: T001. Requirements: All.
  - Acceptance: All listed checks pass. `changeset status` lists the change. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002. There are no parallel tasks.

## Implementation Strategy

One increment that is complete with T001.
