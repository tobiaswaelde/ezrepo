# Tasks: Reject Non-String Search and Name Values

**Input**: Design documents from `/specs/008-invalid-string-input/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Get a useful answer to an invalid request (Priority: P1) 🎯 MVP

**Goal**: Invalid values reach the validation instead of failing before it.

**Independent Test**: Send each affected field as a list, a number, and an object.

- [x] T001 [US1] Trim only strings in the nine DTO files listed in `specs/008-invalid-string-input/plan.md`, and add `apps/api/src/config/string-input.spec.ts`.
  - Depends on: None. Requirements: FR-001, FR-002, FR-003.
  - Acceptance: The test runs every affected DTO through the production validation options. Lists, numbers, objects, and `null` for a required name are rejected with a message that names the field. Strings are trimmed, and an omitted search stays allowed. The test fails without the fix.

**Checkpoint**: The feature is releasable.

## Phase 4: Polish & Cross-Cutting Concerns

- [ ] T002 Run `specs/008-invalid-string-input/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/`.
  - Depends on: T001. Requirements: All.
  - Acceptance: All listed checks pass. `changeset status` lists the change. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002. There are no parallel tasks.

## Implementation Strategy

One increment that is complete with T001.
