# Tasks: Keep Repositories Up to Date

**Input**: Design documents from `/specs/001-repository-updates/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [runner contract](./contracts/runner-api.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code, tests, and documentation instead of separate test tasks.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other [P] tasks of the same phase after its listed dependencies are done.
- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.
- User-visible text goes into every file in `apps/web/i18n/locales/`.
- API changes include the Bruno collection in `apps/api/bruno/` and the web contracts in `apps/web/app/types/api/`.

## Phase 1: Setup

**Purpose**: Make the documented product boundary match the plan.

- [x] T001 Update `PLAN.md`, the status section in `README.md`, and `docs/notifications.md` to the behavior of version 1.0.1, and add the approved runner boundary to `PLAN.md`.
  - Acceptance: No page describes the removed repository-scoped rules. `PLAN.md` states that ezRepo stays read-only and that a separate opt-in runner performs writes. `pnpm docs:check` passes.

## Phase 2: Foundational

No shared code blocks all stories. US1 can start after T001. The runner foundation is part of US2 because US1 does not need it.

## Phase 3: User Story 1 - Receive one digest instead of many messages (Priority: P1) 🎯 MVP

**Goal**: Group non-urgent notifications per channel and offer Telegram as a guided channel.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 1.

- [x] T002 [US1] Add delivery modes to `apps/api/prisma/notification-channel.prisma` and digest fields to `apps/api/prisma/notification-delivery.prisma` with a migration, and expose them in `apps/api/src/modules/notifications/dto/notification-channel.dto.ts`. Follow `data-model.md` for `NotificationChannel.deliveryMode`, `NotificationChannel.urgentSeverity`, `NotificationDelivery.dueAt`, and `NotificationDelivery.digestId`.
  - Depends on: T001. Requirements: FR-001, FR-003.
  - Acceptance: Existing channels stay `IMMEDIATE` after the migration. Invalid values are rejected.
- [x] T003 [US1] Set `dueAt` when deliveries are created in `apps/api/src/modules/notifications/notifications.service.ts`, including the urgent bypass for security alerts.
  - Depends on: T002. Requirements: FR-001, FR-003.
  - Acceptance: Tests cover all modes, the hour boundary, the daily time, each severity, and a disabled threshold.
- [x] T004 [US1] Group due deliveries per channel in `apps/api/src/modules/notifications/notification-delivery.service.ts` and render digests in `apps/api/src/modules/notifications/notification-channel-adapter.ts` for Apprise and browser push.
  - Depends on: T003. Requirements: FR-002.
  - Acceptance: Five events create one message grouped by repository. A retry does not send an event twice after a successful delivery. Long digests are shortened with a link to ezRepo. Empty digests are not sent.
- [x] T005 [P] [US1] Add the Telegram channel type in `apps/api/prisma/notification-channel-type.prisma`, `apps/api/src/modules/notifications/notification-channel-url.service.ts`, and `apps/web/app/components/modules/notifications/channel-dialog.vue`. Follow `data-model.md` for `NotificationChannelType`.
  - Depends on: T002. Requirements: FR-004.
  - Acceptance: Bot token and chat ID are validated, encrypted, and never returned. A test message arrives in a real chat, or the missing check is reported.
- [x] T006 [US1] Add delivery mode and urgent threshold to `apps/web/app/components/modules/notifications/channel-dialog.vue`, show digests in `apps/web/app/pages/notifications/history.vue`, and document them in `docs/notifications.md`.
  - Depends on: T004, T005. Requirements: FR-001, FR-003.
  - Acceptance: `apps/web/tests/e2e/notifications.spec.ts` covers creating and editing an hourly channel.

**Checkpoint**: US1 is releasable. Run Scenario 1.

## Phase 4: User Story 2 - See which packages are outdated (Priority: P2)

**Goal**: Import package inventories from a runner and show and announce available updates.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 2.

- [x] T007 [US2] Verify a Renovate lookup on a read-only clone with the version to be pinned, record the result in `specs/001-repository-updates/research.md`, and store a reduced report as fixture in `integrations/n8n/fixtures/renovate-report.json`.
  - Depends on: T001.
  - Acceptance: The fixture has all contract fields and contains no credentials. A gap stops this story until the plan is revised.
- [x] T008 [US2] Add runner models in `apps/api/prisma/runner.prisma` and `apps/api/prisma/runner-repository.prisma` with a migration, and administration and token authentication in `apps/api/src/modules/runners/`. Follow `data-model.md` for `Runner.tokenHash`, `Runner.tokenPrefix`, `Runner.revokedAt`, `RunnerRepository.repositoryId`, and `RunnerRepository.repairRules`.
  - Depends on: T001. Requirements: FR-009, FR-010.
  - Acceptance: The token is shown once and accepted only below `/api/v1/runner`. Revoked tokens fail. `GET /repositories` returns only assigned repositories.
- [x] T009 [US2] Add inventory models in `apps/api/prisma/package-inventory.prisma` and `apps/api/prisma/package-update.prisma` with a migration, and the import in `apps/api/src/modules/package-updates/`. Follow `data-model.md` for `PackageInventory.capturedAt`, `PackageUpdate.announcedAt`, `PackageUpdate.updateType`, and `PackageUpdate.state`.
  - Depends on: T007, T008. Requirements: FR-005.
  - Acceptance: Repeated imports change nothing. Older imports get `409`. Missing updates become `GONE`. 1,000 updates import within 10 seconds.
- [x] T010 [US2] Add the permission-aware update list with filters, security match, and outdated marker in `apps/api/src/modules/package-updates/package-updates-query.service.ts` and `apps/api/src/casl/casl-ability.factory.ts`.
  - Depends on: T009. Requirements: FR-005, FR-007, FR-008.
  - Acceptance: Integration tests prove isolation between repositories. Security updates sort first. Security details stay hidden from users who cannot read alerts.
- [x] T011 [P] [US2] Emit `PACKAGE_UPDATE_AVAILABLE` from `apps/api/src/modules/package-updates/` through `apps/api/src/modules/notifications/notifications.service.ts`. Follow `data-model.md` for `NotificationEventType` and `NotificationDelivery.packageUpdateId`.
  - Depends on: T009. Requirements: FR-006.
  - Acceptance: The first import is silent. Each version is announced once per repository and package, even when it appears in several manifests.
- [x] T012 [P] [US2] Add the Updates page in `apps/web/app/pages/updates/index.vue` with components in `apps/web/app/components/modules/updates/` and an entry in `apps/web/app/composables/app/navigation-items.ts`.
  - Depends on: T010. Requirements: FR-005, FR-007, FR-008.
  - Acceptance: A new `apps/web/tests/e2e/updates.spec.ts` covers list, filters, empty state, outdated data, and a user without access.
- [x] T013 [P] [US2] Add runner administration in `apps/web/app/pages/admin/settings/runners.vue`, including one-time token display, repository assignment, last contact, and revocation.
  - Depends on: T008. Requirements: FR-009.
  - Acceptance: Only system administrators can open the page. A browser test covers creation and revocation.
- [x] T014 [US2] Add the scheduled lookup workflow in `integrations/n8n/lookup.json`, the Renovate configuration in `integrations/n8n/renovate-lookup.json`, and the setup guide in `docs/guide/package-updates.md`.
  - Depends on: T009, T011, T013. Requirements: FR-006, FR-010.
  - Acceptance: The workflow contains no credentials or private hosts. A run against ezRepo fills the Updates page. The provider token used is read-only.

**Checkpoint**: US2 is releasable. Run Scenario 2.

## Phase 5: User Story 3 - Apply an approved update without AI (Priority: P3)

**Goal**: Turn an approval into a tested and merged pull request.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 3.

- [x] T015 [US3] Verify that the pinned Renovate can apply exactly one approved update, and record the result in `specs/001-repository-updates/research.md`.
  - Depends on: T014.
  - Acceptance: Exactly one pull request appears in a test repository, and no dashboard issue is needed. A gap stops this story until the plan is revised.
- [x] T016 [US3] Add `headSha` to `apps/api/prisma/pull-request.prisma` with a migration and fill it in `apps/api/src/modules/providers/github/github-actions.adapter.ts` and `apps/api/src/modules/providers/work-item-sync.service.ts`. Follow `data-model.md` for `PullRequest.headSha`.
  - Depends on: T001. Requirements: FR-014.
  - Acceptance: The workflow status refers only to runs of the current head commit. Other providers keep working with an empty value.
- [x] T017 [US3] Add the request models in `apps/api/prisma/update-request.prisma`, `apps/api/prisma/update-request-item.prisma`, `apps/api/prisma/update-decision.prisma`, and `apps/api/prisma/update-job.prisma` with a migration, and the state machine in `apps/api/src/modules/update-requests/update-request-state.ts`. Follow `data-model.md` for `UpdateRequest.state`, `UpdateRequest.aiAttempted`, `UpdateRequestItem.toVersion`, `UpdateDecision.kind`, `UpdateJob.kind`, and `UpdateJob.status`.
  - Depends on: T009. Requirements: FR-013, FR-017.
  - Acceptance: Table tests cover every allowed and forbidden transition. The database permits one active request per package update.
- [x] T018 [US3] Add approval, cancellation, merge confirmation, and history in `apps/api/src/modules/update-requests/` with opt-in from `apps/api/prisma/repository.prisma`. Follow `data-model.md` for `Repository.updatesEnabled`.
  - Depends on: T017. Requirements: FR-011, FR-012, FR-013, FR-016, FR-017.
  - Acceptance: Integration tests cover viewers, managers of other repositories, double approval, bundles, single major updates, missing checks, and lost access.
- [x] T019 [US3] Add claim, heartbeat, and result routes in `apps/api/src/modules/runners/runner-jobs.controller.ts` with durable leases. Follow `data-model.md` for `UpdateJob.leaseExpiresAt`.
  - Depends on: T008, T017. Requirements: FR-010, FR-017.
  - Acceptance: Two parallel claims never return the same job. Expired leases return. Repeated results change nothing. Unknown fields and free-form logs are rejected.
- [x] T020 [US3] Advance requests from synchronized checks in `apps/api/src/modules/update-requests/update-request-progress.service.ts`, including targeted synchronization in `apps/api/src/modules/providers/sync-queue.service.ts`.
  - Depends on: T016, T018, T019. Requirements: FR-014, FR-015.
  - Acceptance: Tests cover merge policy, repair order, changed head commits, pending and missing checks, and manual merge or closure.
- [x] T021 [P] [US3] Emit `UPDATE_ACTION_REQUIRED` and `UPDATE_COMPLETED` through `apps/api/src/modules/notifications/notifications.service.ts`. Follow `data-model.md` for `NotificationDelivery.updateRequestId`.
  - Depends on: T020. Requirements: FR-018.
  - Acceptance: Each event is sent once and links to the update in ezRepo.
- [x] T022 [P] [US3] Add approval, bundle selection, confirmation, and history in `apps/web/app/pages/updates/[id].vue` and `apps/web/app/components/modules/updates/`, and opt-in in `apps/web/app/components/modules/repositories/details/`.
  - Depends on: T020. Requirements: FR-011, FR-012, FR-016, FR-017.
  - Acceptance: Browser tests cover approval, major confirmation, offline runner, unavailable approval, and a viewer.
- [x] T023 [US3] Add the update workflow in `integrations/n8n/apply.json` with allowlist, version comparison, merge guard, and the repair rules `regenerate-lockfile`, `format`, and `add-changeset`. Document the setup and the security boundary in `docs/guide/package-updates.md`.
  - Depends on: T015, T019. Requirements: FR-009, FR-014, FR-015.
  - Acceptance: A changed head commit is not merged. A repository outside the allowlist is refused. Restarting during `APPLY` creates no second pull request.
- [ ] T024 [US3] Enable updates for ezRepo as pilot and turn off Dependabot version updates in `.github/dependabot.yml`.
  - Depends on: T021, T022, T023.
  - Acceptance: Security updates stay enabled. One patch update completes, and one major update waits for confirmation. Open Dependabot pull requests are listed for the maintainer and not closed automatically.
  - Status: Dependabot is configured. The task stays open until the maintainer has set up the runner and the pilot updates have completed.

**Checkpoint**: US3 is releasable. Run Scenario 3.

## Phase 6: User Story 4 - Use AI only for a failed update (Priority: P4)

**Goal**: Allow one bounded AI repair after a separate confirmation.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 4.

- [x] T025 [US4] Verify that n8n can start, observe, and interrupt an opencode session, check its visibility in OpenChamber, and record the result in `specs/001-repository-updates/research.md`.
  - Depends on: T015.
  - Acceptance: The endpoints of the installed version are documented without private hosts. A gap stops this story until the plan is revised.
- [x] T026 [US4] Add the AI confirmation, attempt limit, and time limit in `apps/api/src/modules/update-requests/` and the project link in `apps/api/prisma/repository.prisma`. Follow `data-model.md` for `Repository.codingProjectKey` and `UpdateRequest.aiAttempted`.
  - Depends on: T020. Requirements: FR-019, FR-020.
  - Acceptance: No `AI_REPAIR` job exists without a decision. A second attempt is rejected. A changed update always waits for a merge confirmation.
- [x] T027 [P] [US4] Add the AI confirmation and result to `apps/web/app/pages/updates/[id].vue` and the project link to `apps/web/app/components/modules/repositories/details/`.
  - Depends on: T022, T026. Requirements: FR-019.
  - Acceptance: Browser tests cover confirmation, a missing project, a failed attempt, and the final merge confirmation.
- [ ] T028 [US4] Add the repair workflow in `integrations/n8n/ai-repair.json` with a time limit and a restricted session, and document it in `docs/guide/package-updates.md`.
  - Depends on: T023, T025, T026. Requirements: FR-020, FR-021.
  - Acceptance: The session cannot push to other branches or merge. A timeout interrupts it. Logs are passed as marked untrusted data.

**Checkpoint**: US4 is releasable. Run Scenario 4.

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T029 Review the complete feature against `specs/001-repository-updates/spec.md`, run all scenarios in `specs/001-repository-updates/quickstart.md`, and record the evidence in the issue.
  - Depends on: T006, T014, T024, T028.
  - Acceptance: Every requirement and success criterion has evidence. SC-004 is measured over at least 10 approved updates. ezRepo contains no provider write call.

## Dependencies & Execution Order

- US1 depends only on T001.
- US2 depends on T001 and can run in parallel with US1. Without US1, its notifications arrive immediately.
- US3 depends on US2.
- US4 depends on US3.
- T007, T015, and T025 test assumptions first. If one fails, the plan is revised before more code is written.

## Parallel Example

```text
US2, after T009 and T008: T011 (notifications) and T013 (runner administration)
US3, after T020: T021 (notifications) and T022 (web)
```

## Implementation Strategy

1. Complete T001 to T006 and release US1 as MVP. It needs neither n8n nor opencode.
2. Complete each following story, run its scenario, and use it before starting the next one.
3. Deliver each story as its own pull request with one changeset. `AGENTS.md` currently prescribes one changeset per Spec Kit feature, so the maintainer has to agree to this split before implementation starts.
