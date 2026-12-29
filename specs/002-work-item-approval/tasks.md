# Tasks: Approve and Automate Issues and Pull Requests

**Input**: Design documents from `/specs/002-work-item-approval/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [runner contract](./contracts/runner-api.md), [inbox contract](./contracts/inbox-ui.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code, tests, and documentation instead of separate test tasks.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other [P] tasks of the same phase after its listed dependencies are done.
- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.
- User-visible text goes into every file in `apps/web/i18n/locales/`.
- API changes include the Bruno collection in `apps/api/bruno/` and the web contracts in `apps/web/app/types/api/`.
- Field rules are defined in [data-model.md](./data-model.md). Tasks name the fields that they implement.

## Phase 1: Setup

- [x] T001 Add the approval workflow, the one-way label mirror, and the rule that decisions need a signed-in session to `PLAN.md`.
  - Depends on: None. Requirements: FR-014.
  - Acceptance: `PLAN.md` still states that ezRepo is read-only at the providers. It does not yet describe agent prompts, which follow in T027. `pnpm docs:check` passes.

## Phase 2: Foundational

No shared code blocks all stories. The work items of US1 are the basis for the later stories.

## Phase 3: User Story 1 - Decide on new issues and pull requests in an inbox (Priority: P1) 🎯 MVP

**Goal**: Read and decide on every new issue and pull request on a phone or a computer.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 1.

- [x] T002 [US1] Add the models in `apps/api/prisma/work-item.prisma`, `apps/api/prisma/work-item-decision.prisma`, and `apps/api/prisma/work-item-transition.prisma` with a migration that creates `NEW` items for open issues and pull requests, and the state machine in `apps/api/src/modules/work-item-workflow/work-item-state.ts`. Follow `data-model.md` for `WorkItem.kind`, `WorkItem.issueId`, `WorkItem.pullRequestId`, `WorkItem.state`, `WorkItem.approvedFingerprint`, `WorkItem.linkedPullRequestId`, `WorkItemDecision.kind`, `WorkItemDecision.comment`, and `WorkItemTransition.decisionId`.
  - Depends on: T001. Requirements: FR-001, FR-007.
  - Acceptance: Table tests cover every allowed and forbidden transition for issues and pull requests. The migration works with existing data and creates no notification. The retention job still deletes old closed entries.
- [x] T003 [US1] Create and update work items in `apps/api/src/modules/providers/work-item-sync.service.ts` through `apps/api/src/modules/work-item-workflow/work-item-progress.service.ts`: new entries, expired approvals, closing, merging, and reopening.
  - Depends on: T002. Requirements: FR-001, FR-006, FR-007.
  - Acceptance: Tests cover a changed title, description, commit, and target branch, a repeated synchronization, a newly added repository, and closed and reopened entries. A synchronization without changes writes no transition.
- [x] T004 [US1] Add permission-aware list, details, counts, and decisions in `apps/api/src/modules/work-item-workflow/` and `apps/api/src/casl/casl-ability.factory.ts`. Exclude pull requests of package updates from decisions.
  - Depends on: T003. Requirements: FR-002, FR-005, FR-006, FR-007.
  - Acceptance: Integration tests cover viewers, managers of other repositories, an outdated fingerprint with `409`, two decisions at the same time, rejecting several items, and an approval by a user who loses access.
- [x] T005 [P] [US1] Read comments on demand through `apps/api/src/modules/providers/provider-adapter.ts` and `apps/api/src/modules/providers/github/github-actions.adapter.ts`, with a route in `apps/api/src/modules/work-item-workflow/`.
  - Depends on: T004. Requirements: FR-003.
  - Acceptance: Only users with access to the item can read its comments. Nothing is stored. Provider errors, rate limits, and unsupported providers return a clear state instead of failing the page.
- [x] T006 [US1] Add the inbox list in `apps/web/app/pages/inbox/[[id]].vue` and `apps/web/app/components/modules/inbox/list/`, with views, repository groups, filters in the address, multiple rejection, and the counter in `apps/web/app/composables/app/navigation-items.ts`.
  - Depends on: T004. Requirements: FR-002, FR-004.
  - Acceptance: Browser tests cover grouping, filters after a reload, an empty inbox, and the keyboard. At 360 pixels, the page has no horizontal scrolling.
- [x] T007 [US1] Add details, history, comments, and decisions in `apps/web/app/pages/inbox/[[id]].vue`, `apps/web/app/components/modules/inbox/details/`, and `apps/web/app/components/modules/inbox/decision/`, and show the status in `apps/web/app/components/modules/work-items/detail-page.vue`.
  - Depends on: T005, T006. Requirements: FR-003, FR-004, FR-005, FR-006.
  - Acceptance: Browser tests at 360, 768, and 1440 pixels cover the layout of the inbox contract, the restored list position, the next item after a decision, an outdated item, withdrawal, and a viewer. Actions keep their loading state until the request ends.
- [x] T008 [P] [US1] Emit `WORK_ITEM_ACTION_REQUIRED` and `WORK_ITEM_STATUS_CHANGED` through `apps/api/src/modules/notifications/notifications.service.ts`, offer them in `apps/web/app/components/modules/notifications/channel-dialog.vue`, and link to the inbox. Follow `data-model.md` for `NotificationDelivery.workItemId` and `WorkItem.announcedAt`.
  - Depends on: T004. Requirements: FR-008.
  - Acceptance: Each automatic change causes at most one of the two events, once per channel. Decisions of a user and the first import cause none.
- [x] T009 [US1] Begin digests with counts of new and completed entries and open decisions in `apps/api/src/modules/notifications/notification-delivery.service.ts` and `apps/api/src/modules/notifications/notification-channel-adapter.ts`.
  - Depends on: T008. Requirements: FR-009.
  - Acceptance: Tests cover every counted type, only subscribed repositories, a shortened digest that keeps its counts, and a digest without completed entries.
- [ ] T010 [US1] Document the inbox, the status, and the new events in `docs/guide/inbox.md` and `docs/notifications.md`, and add the page to `docs/.vitepress/config.mts`.
  - Depends on: T007, T009. Requirements: FR-006, FR-008.
  - Acceptance: The guide explains when an approval expires and that approvals have no further effect without automation. `pnpm docs:check` passes.

**Checkpoint**: US1 is releasable. Run Scenario 1.

## Phase 4: User Story 2 - Connect n8n with a restricted API token and mirror the status as labels (Priority: P2)

**Goal**: Give tools exactly the access they need and show the status at the provider.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 2.

- [ ] T011 [US2] Add `apps/api/prisma/api-token.prisma` and `apps/api/prisma/api-token-repository.prisma` with a migration, and creation, listing, revocation, and the reduced ability in `apps/api/src/modules/api-tokens/` and `apps/api/src/casl/casl-ability.factory.ts`. Follow `data-model.md` for `ApiToken.tokenHash`, `ApiToken.tokenPrefix`, `ApiToken.permissions`, `ApiToken.allRepositories`, `ApiToken.runnerId`, `ApiToken.expiresAt`, `ApiToken.revokedAt`, and `ApiTokenRepository.repositoryId`.
  - Depends on: T001. Requirements: FR-010, FR-011, FR-012.
  - Acceptance: Tests cover every role, a changed role, a lost membership, a deleted owner, selected repositories, expiry, and revocation. The token is shown once and never logged.
- [ ] T012 [US2] Accept API tokens with declared permissions through a guard in `apps/api/src/modules/api-tokens/api-token.guard.ts` on the read routes and on the existing routes in `apps/api/src/modules/runners/`. Follow `data-model.md` for `Runner.tokenHash` and `Runner.tokenPrefix`.
  - Depends on: T011. Requirements: FR-011, FR-012, FR-013.
  - Acceptance: A test lists all routes and fails if a route accepts API tokens without a permission. Decisions, administration, and credentials are refused for every token. Existing runner tokens still work for package updates only.
- [ ] T013 [P] [US2] Add token management for users and the overview for administrators in `apps/web/app/components/modules/api-tokens/`, and change `apps/web/app/components/modules/runners/` to create a token for a runner.
  - Depends on: T012. Requirements: FR-010, FR-013.
  - Acceptance: Browser tests cover selecting permissions and repositories, the single display of the token, revocation, and the warning before the owner of a runner token is deleted or loses the administrator role.
- [ ] T014 [US2] Add `apps/api/prisma/work-item-task.prisma` with a migration, and claim, heartbeat, and result routes in `apps/api/src/modules/runners/work-item-tasks.controller.ts`. Share the lease logic with `apps/api/src/modules/runners/runner-jobs.service.ts`. Follow `data-model.md` for `WorkItemTask.kind`, `WorkItemTask.key`, `WorkItemTask.payload`, `WorkItemTask.status`, and `WorkItemTask.leaseExpiresAt`.
  - Depends on: T004, T012. Requirements: FR-018.
  - Acceptance: Two parallel claims never return the same task. Tests cover expired leases per kind, cancelled tasks, repeated results, a kind without permission, unknown fields, and another runner. The tests of the existing jobs still pass.
- [ ] T015 [US2] Create `LABEL` tasks for status changes in `apps/api/src/modules/work-item-workflow/label-mirror.service.ts`, with label names in `apps/api/src/modules/settings/`, activation in `apps/api/prisma/repository.prisma`, and both settings in the web application. Follow `data-model.md` for `ApplicationSettings.statusLabels`, `Repository.labelsEnabledAt`, and `WorkItem.appliedLabel`.
  - Depends on: T014. Requirements: FR-015, FR-016.
  - Acceptance: Tests cover a changed and an empty name, several quick changes that result in one task, and a repository without activation. A label read from the provider never changes a status.
- [ ] T016 [US2] Add the label workflow in `integrations/n8n/labels.json` and `integrations/n8n/work-item.mjs`, with its own allowlist for repositories, kinds, and label prefixes. Document tokens and setup in `docs/guide/api-tokens.md` and `docs/guide/automation.md`.
  - Depends on: T015. Requirements: FR-013, FR-014, FR-016.
  - Acceptance: Script tests against a local server cover a missing label, the removal of the previous label, unchanged other labels, a repeated task, and a refused prefix. The guide states the minimal provider permissions and that no inbound access to the local network is needed.

**Checkpoint**: US2 is releasable. Run Scenario 2 with the real runner. T024 of feature 001 has to be completed first.

## Phase 5: User Story 3 - Merge an approved pull request (Priority: P3)

**Goal**: Merge exactly the approved state after all checks pass.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 3.

- [ ] T017 [US3] Create `MERGE` tasks after passed checks in `apps/api/src/modules/work-item-workflow/work-item-progress.service.ts`. Reuse `evaluateChecks` and the targeted synchronization of `apps/api/src/modules/update-requests/update-request-progress.service.ts`. Follow `data-model.md` for `Repository.mergesEnabledAt`, `WorkItem.approvedHeadSha`, and `WorkItem.approvedTargetBranch`.
  - Depends on: T014. Requirements: FR-006, FR-015, FR-017.
  - Acceptance: Tests cover pending, failed, and missing checks, a draft, a changed commit and target branch, a manual merge, an approval before activation, and lost access.
- [ ] T018 [P] [US3] Show the reasons that prevent an approval, the check status, and the activation in `apps/web/app/components/modules/inbox/` and `apps/web/app/components/modules/repositories/details/`.
  - Depends on: T017. Requirements: FR-003, FR-015, FR-017.
  - Acceptance: Browser tests cover "Approve and merge", every reason, a failed merge with retry, and a pull request of a package update with its link.
- [ ] T019 [US3] Add the merge step to `integrations/n8n/work-item.mjs` with the workflow `integrations/n8n/merge.json`, and extend `docs/guide/automation.md`.
  - Depends on: T016, T017. Requirements: FR-014, FR-017.
  - Acceptance: Script tests prove that a changed commit or target branch, a conflict, and missing required checks are not merged and return the matching error code. A repeated task after a merge succeeds without effect.

**Checkpoint**: US3 is releasable. Run Scenario 3.

## Phase 6: User Story 4 - Let an agent plan an approved issue (Priority: P4)

**Goal**: Turn an approved issue into a reviewable plan without access to credentials or the local network.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 4.

- [ ] T020 [US4] Verify the assumptions of R5, R5a, and R6 with OpenCode, Claude Code, and Codex in a container and record the result in `specs/002-work-item-approval/research.md`.
  - Depends on: T001. Requirements: FR-021, FR-023, FR-025.
  - Acceptance: For each agent, a second prompt continues an existing session, including after a restart. The container reaches the model provider, but neither the local network nor ezRepo. The visibility in OpenChamber and the linked branch are documented without private hosts. A gap of OpenCode stops this story until the plan is revised. A gap of another agent postpones only its adapter (T033).
- [ ] T021 [US4] Add `apps/api/prisma/prompt-template.prisma` with a migration, and defaults, rendering, preview, and permissions in `apps/api/src/modules/prompt-templates/`. Follow `data-model.md` for `PromptTemplate.kind`, `PromptTemplate.scopeKey`, and `PromptTemplate.body`.
  - Depends on: T001. Requirements: FR-019, FR-020.
  - Acceptance: Tests cover the fallback from repository to global to built-in text, unknown placeholders, placeholders inside an issue, the markers for third-party text, and the permissions for both scopes.
- [ ] T022 [P] [US4] Add the prompt editor with placeholders, preview, and reset in `apps/web/app/components/modules/prompts/`, for global prompts in `apps/web/app/pages/admin/settings/` and per repository in `apps/web/app/components/modules/repositories/details/`.
  - Depends on: T021. Requirements: FR-019.
  - Acceptance: Browser tests cover saving, an unknown placeholder, the preview, resetting an override, and a manager without access to global prompts.
- [ ] T032 [US4] Add the agent selection with a matching label and help text for the project reference in `apps/api/prisma/repository.prisma`, `apps/api/src/modules/repositories/`, `apps/api/src/modules/runners/`, and `apps/web/app/components/modules/repositories/details/`. Follow `data-model.md` for `Repository.codingAgent` and `Repository.codingProjectKey`.
  - Depends on: T014. Requirements: FR-021, FR-025.
  - Acceptance: Existing repositories keep OpenCode. Tests cover every agent, a path as reference, and an AI repair with an unsupported agent. Browser tests show that the label changes with the selection in English and German.
- [ ] T023 [US4] Create `PLAN` tasks and store plans and sessions in `apps/api/src/modules/work-item-workflow/agent-task.service.ts`, `apps/api/prisma/work-item-plan.prisma`, and `apps/api/prisma/agent-session.prisma` with a migration. Follow `data-model.md` for `Repository.agentTasksEnabledAt`, `Repository.agentTimeLimitMinutes`, `Repository.codingProjectKey`, `WorkItem.approvedTitle`, `WorkItem.approvedBody`, `WorkItem.branchName`, `WorkItemPlan.revision`, `WorkItemPlan.body`, `WorkItemPlan.commentUrl`, and `AgentSession.externalId`.
  - Depends on: T014, T020, T021, T032. Requirements: FR-006, FR-015, FR-018, FR-020, FR-021, FR-022, FR-025.
  - Acceptance: Tests cover the approved text in the task, a missing coding project, an approval before activation, requested changes in the same session, a changed agent that starts a new session, a cancelled task after a changed description, a failure without automatic repetition, and an invalid comment address.
- [ ] T024 [P] [US4] Show plan, revisions, change requests, chat reference, and agent activation in `apps/web/app/components/modules/inbox/` and `apps/web/app/components/modules/repositories/details/`.
  - Depends on: T023. Requirements: FR-003, FR-005, FR-021.
  - Acceptance: Browser tests at 360 and 1440 pixels cover approving a plan, requesting changes with a comment, a failed task with retry, and unsafe Markdown in a plan.
- [ ] T025 [US4] Add the isolated agent environment in `integrations/n8n/agent/`, with a Compose file, the network allowlist, and a check script.
  - Depends on: T020. Requirements: FR-023.
  - Acceptance: The check script proves that ezRepo, n8n, other local hosts, and provider credentials are not reachable from the shell of the agent, and that a package registry is. It fails if one rule is missing.
- [ ] T026 [US4] Add the agent workflow in `integrations/n8n/agent.json` and `integrations/n8n/agent.mjs`: worktree, session, time limit, checked result, branch, and comment on the issue. Share the checks with `integrations/n8n/ai-repair.mjs`.
  - Depends on: T023, T025. Requirements: FR-014, FR-021, FR-022, FR-023.
  - Acceptance: Script tests with a scripted model cover a success, a second prompt, a missing session, a foreign session, the time limit, a cancelled task, a changed workflow, a symbolic link, and a repeated comment. A discarded result leaves nothing at the provider.
- [ ] T033 [US4] Add adapters for Claude Code, Codex, and a custom script in `integrations/n8n/agent.mjs`, and map agent and project reference to a command and a directory in the configuration of the runner.
  - Depends on: T026. Requirements: FR-021, FR-023, FR-025.
  - Acceptance: Script tests with a replaced command-line tool cover the first and a second prompt, a missing session, an unknown combination, and the time limit for each agent. No adapter accepts a path or command from ezRepo.
- [ ] T027 [US4] Document the agent setup, the boundary between agent and runner, and the risks for repository secrets in `docs/guide/automation.md`, and update the runner section in `PLAN.md`.
  - Depends on: T026, T033. Requirements: FR-023.
  - Acceptance: The guide leads from an existing runner to the first plan. It names the remaining access of the agent to its model credential. `pnpm docs:check` passes.

**Checkpoint**: US4 is releasable. Run Scenario 4 and review at least five plans before starting US5.

## Phase 7: User Story 5 - Let the agent implement an approved plan (Priority: P5)

**Goal**: Turn an approved plan into a linked pull request in the same chat.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 5.

- [ ] T028 [US5] Create `IMPLEMENT` tasks and link the reported pull request in `apps/api/src/modules/work-item-workflow/agent-task.service.ts`, and read closing keywords for references in `apps/api/src/modules/work-item-workflow/issue-reference.ts`. Follow `data-model.md` for `WorkItemPlan.commitSha` and `WorkItem.linkedPullRequestId`.
  - Depends on: T017, T023. Requirements: FR-006, FR-021, FR-022, FR-024.
  - Acceptance: Tests cover the approved plan commit, requested changes for the same pull request, a pull request closed without a merge, a merge into another branch, and a foreign pull request that mentions the issue without changing its status.
- [ ] T029 [P] [US5] Show the linked pull request, references, and the complete history in `apps/web/app/components/modules/inbox/details/`.
  - Depends on: T024, T028. Requirements: FR-003, FR-024.
  - Acceptance: Browser tests follow an issue from the approved plan to `DONE`, including the change between issue and pull request on a phone and requested changes.
- [ ] T030 [US5] Extend `integrations/n8n/agent.mjs` with the implementation: approved commit, same session or a new one with the plan, push, and one pull request with a closing reference.
  - Depends on: T026, T028. Requirements: FR-014, FR-021, FR-023, FR-024.
  - Acceptance: Script tests cover a changed branch, a missing session, no change, a discarded result, a second run that updates the same pull request, and a repeated creation without a duplicate.

**Checkpoint**: US5 is releasable. Run Scenario 5.

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T031 Review the complete feature against `specs/002-work-item-approval/spec.md`, run all scenarios in `specs/002-work-item-approval/quickstart.md`, and record the evidence in the issue.
  - Depends on: T010, T019, T027, T029, T030.
  - Acceptance: Every requirement and success criterion has evidence. SC-004 is measured with at least 5 issues in the pilot repository. ezRepo contains no provider write call.

## Dependencies & Execution Order

- US1 depends only on T001 and needs no runner.
- US2 depends on the work items of US1. Its token part (T011 to T013) depends only on T001.
- US3 and US4 depend on US2 and are independent of each other.
- US5 depends on US3 and US4.
- T020 tests assumptions first. If it fails, the plan is revised before more code of US4 is written.

## Parallel Example

```text
US1, after T004: T005 (comments), T006 (list), and T008 (notifications)
US2, after T012: T013 (web) and T014 (tasks)
US4, after T021: T022 (prompt editor) and T023 (plan tasks, also needs T020)
```

## Implementation Strategy

1. Complete T001 to T010 and release US1 as MVP.
2. Complete each following story, run its scenario, and use it before starting the next one.
3. Deliver each story as its own pull request with one changeset, as in feature 001. `AGENTS.md` prescribes one changeset per Spec Kit feature, so the maintainer confirms this split together with the start of the implementation.
