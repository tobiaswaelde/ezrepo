# Tasks: Protect the Users and Provider Accounts Pages

**Input**: Design documents from `/specs/010-admin-page-access/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Return to the dashboard instead of an error page (Priority: P1) 🎯 MVP

**Goal**: Both pages follow the rule of the other administration pages.

**Independent Test**: Open every administration page as a viewer, a manager, and an administrator.

- [x] T001 [US1] Set `middleware: 'admin'` in `apps/web/app/pages/admin/users.vue` and `apps/web/app/pages/admin/providers.vue`, and add `apps/web/tests/e2e/page-access.spec.ts`.
  - Depends on: None. Requirements: FR-001, FR-002, FR-003.
  - Acceptance: The tests open all pages that `apps/web/app/util/access.ts` restricts to administrators, as a viewer and as a manager. Each ends on the dashboard, and no request for users or provider accounts is sent. An administrator still opens both pages.

**Checkpoint**: The feature is releasable.

## Phase 4: Polish & Cross-Cutting Concerns

- [x] T002 Run `specs/010-admin-page-access/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/`.
  - Depends on: T001. Requirements: All.
  - Acceptance: All listed checks pass. `changeset status` lists the change. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002. There are no parallel tasks.

## Implementation Strategy

One increment that is complete with T001.
