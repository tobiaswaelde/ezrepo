# Tasks: Keep the Page While ezRepo Is Unavailable

**Input**: Design documents from `/specs/014-temporarily-unavailable-page/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Stay on the page during a short failure (Priority: P1) 🎯 MVP

**Goal**: A failure of the API no longer looks like a sign-out.

**Independent Test**: Let the request for the current user fail with 429, open a page, let it succeed, and try again.

- [ ] T001 [US1] Remember in `apps/web/app/store/auth.ts` that the session could not be checked, keep the address in `apps/web/app/middleware/{routing.global,admin,manager}.ts`, show `apps/web/app/components/layout/unavailable.vue` from `apps/web/app/app.vue`, add the texts to all locale files in `apps/web/i18n/locales`, and cover it in `apps/web/tests/e2e/unavailable.spec.ts` and `apps/web/tests/e2e/database-update.spec.ts`.
  - Depends on: None. Requirements: FR-001 to FR-007.
  - Acceptance: The tests cover 429, 500, and a network error, both results of trying again, the loading state, 401, protected pages, and a failing setup status. They fail without the change. Screenshots in light and dark mode at 1280 and 360 pixels are checked.

**Checkpoint**: The feature is releasable.

## Phase 4: User Story 2 - Understand the message and the limit (Priority: P2)

**Goal**: The limit is checked and documented.

**Independent Test**: Read the troubleshooting page and compare it with a measurement against the real API.

- [ ] T002 [US2] Describe the message and the request limit in `docs/troubleshooting.md`.
  - Depends on: T001. Requirements: FR-008.
  - Acceptance: The text matches the measured behavior, and the documentation check passes.

**Checkpoint**: The documentation matches the behavior.

## Phase 5: Polish & Cross-Cutting Concerns

- [ ] T003 Run `specs/014-temporarily-unavailable-page/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/`.
  - Depends on: T001, T002. Requirements: All.
  - Acceptance: All listed checks pass. `changeset status` lists the change. Checks that could not run are reported.

## Dependencies & Execution Order

T001 → T002 → T003. There are no parallel tasks.

## Implementation Strategy

T001 changes the behavior. T002 documents it.
