# Tasks: Synchronize Repositories with Dependabot Alerts

**Input**: Design documents from `/specs/006-dependabot-alert-pagination/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code and tests.

## Format: `[ID] [P?] [Story] Description`

- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.

## Phase 1: Setup

No tasks.

## Phase 2: Foundational

No common blocking tasks.

## Phase 3: User Story 1 - Synchronize a repository with Dependabot alerts (Priority: P1) 🎯 MVP

**Goal**: All Dependabot alerts are read without the `page` parameter.

**Independent Test**: The GitHub adapter tests with a server that answers 400 to `page` for Dependabot alerts.

- [x] T001 [US1] Read Dependabot alerts through the `rel="next"` link in `apps/api/src/modules/providers/github/github-actions.adapter.ts`, and extend `apps/api/src/modules/providers/github/github-actions.adapter.spec.ts`.
  - Depends on: None. Requirements: FR-001, FR-002, FR-005.
  - Acceptance: The tests answer by URL. They cover a rejected `page`, an empty list, several pages with every alert exactly once, a full last page without a further request, and a link to a foreign host whose host is never requested. Code scanning and secret scanning still send `page`.

**Checkpoint**: The reported error is fixed.

## Phase 4: User Story 2 - Keep other data current when one alert type is rejected (Priority: P2)

**Goal**: A permanent rejection affects only its own alert type.

**Independent Test**: The GitHub adapter tests with one rejected alert type.

- [x] T002 [US2] Return `UNAVAILABLE` for permanent 4xx errors in `readAlertKind` in `apps/api/src/modules/providers/github/github-actions.adapter.ts`, and extend `apps/api/src/modules/providers/github/github-actions.adapter.spec.ts` and `apps/api/src/modules/providers/security-alert-sync.service.spec.ts`.
  - Depends on: T001, because both change the same files. Requirements: FR-003, FR-004.
  - Acceptance: Tests show that 400 and 422 mark only one type as unavailable, also when a later page is rejected. 401, 408, 425, 429, 403 with a rate limit, 500, and network errors are still thrown. An unavailable type leaves stored alerts unchanged, sends no notification, and is returned as a warning.

**Checkpoint**: The feature is releasable.

## Phase 5: Polish & Cross-Cutting Concerns

- [x] T003 Run the automated checks of `specs/006-dependabot-alert-pagination/quickstart.md` and add one Changeset (`patch` for `ezrepo`) in `.changeset/` with the Changesets CLI.
  - Depends on: T001, T002. Requirements: All.
  - Acceptance: All API tests that need no database, lint, and type check pass. `changeset status` lists the change. The check with a real GitHub account is reported as open.

## Dependencies & Execution Order

T001 → T002 → T003. There are no parallel tasks.

## Implementation Strategy

T001 alone fixes the reported error. T002 limits the effect of similar errors.
