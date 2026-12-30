# Tasks: Agent with Access to GitHub

**Input**: Design documents from `/specs/007-agent-github-access/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [runner contract](./contracts/runner-api.md), [environment contract](./contracts/agent-environment.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code, tests, and documentation instead of separate test tasks.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other [P] tasks of the same phase after its listed dependencies are done.
- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.
- User-visible text goes into every file in `apps/web/i18n/locales/`.
- API changes include the Bruno collection in `apps/api/bruno/` and the web contracts in `apps/web/app/types/api/`.
- Field rules are defined in [data-model.md](./data-model.md). Tasks name the fields that they implement.

## Phase 1: Setup

**Purpose**: Change the approved architecture and test the assumptions about GitHub before code depends on them.

- [ ] T001 Describe the agent with restricted access, the remaining risk, and the unchanged read-only rule of ezRepo in `PLAN.md`, and mark FR-023 and the tasks T028 to T030 as replaced in `specs/002-work-item-approval/spec.md` and `specs/002-work-item-approval/tasks.md`.
  - Depends on: None. Requirements: FR-015, FR-024.
  - Acceptance: No document still says that the agent has no provider credentials. `pnpm docs:check` passes.
- [ ] T002 Test the points marked "To verify" for phases 1, 2, and 3 with a manually created app and a test repository, and record commands and results in `specs/007-agent-github-access/research.md`.
  - Depends on: None. Needs the maintainer to create the app and the ruleset.
  - Acceptance: R1, R2, R3, R4, and R6 state the observed result. If the app cannot create a linked branch, bypasses the ruleset, or can push a changed workflow, the plan is revised and approved before the affected story starts.

## Phase 2: Foundational

**Purpose**: Access to GitHub that every story uses. No user story can start before this phase is complete.

- [ ] T003 Create `integrations/n8n/github-app.mjs`, which selects the app by the owner in `github-apps.json`, compares the permissions of the app, and issues, checks, and revokes tokens for one repository. Test it in `apps/api/src/modules/runners/github-app-script.spec.ts`.
  - Depends on: T002. Requirements: FR-016, FR-019, FR-026.
  - Acceptance: Tests with a fake GitHub API cover two owners, a different case of the owner, a missing entry, a missing installation, a missing permission, an additional permission with write access, a read-only token, and a revocation. No output contains the key or a token.
- [ ] T004 [P] Create `integrations/n8n/setup-github-app.mjs`, which creates an app from a manifest as described in `contracts/agent-environment.md`. Test it in `apps/api/src/modules/runners/github-app-script.spec.ts` after the tests of T003.
  - Depends on: T003. Requirements: FR-026.
  - Acceptance: Tests cover a user, an organization, a wrong state, a repeated code, an existing entry with and without `--replace`, and the file permissions of the key. The page listens only on the loopback interface.
- [ ] T005 Add the GitHub CLI, the `gh` wrapper, the Git credential helper, and the `tmpfs` for the token to `integrations/n8n/agent/Dockerfile` and `integrations/n8n/agent/compose.yaml`, and add `github.com` and `api.github.com` to `integrations/n8n/agent/allowlist.txt`.
  - Depends on: T002. Requirements: FR-016, FR-018.
  - Acceptance: The image builds with a pinned version of the GitHub CLI. Git and `gh` use the current content of the token file and fail without it. The credential helper answers for no other host. `agent-gateway.spec.ts` still passes.
- [ ] T006 Issue, renew, remove, and revoke the token during a task in `integrations/n8n/agent.sh` and `integrations/n8n/agent.mjs`, and test this in `apps/api/src/modules/runners/agent-script.spec.ts`.
  - Depends on: T003, T005. Requirements: FR-016, FR-019, FR-020.
  - Acceptance: Tests cover a renewal during a long task, and removal and revocation after success, failure, time limit, cancellation, and a stopped runner. The token is no argument of a process and appears in no log. Missing access ends the task with `NO_ACCESS` before a session starts.

**Checkpoint**: The agent has access during a task. Plans are still published by the runner.

## Phase 3: User Story 1 - Let the agent publish an implementation (Priority: P1) 🎯 MVP

**Goal**: Turn an approved plan into a pull request with passed checks.

**Independent Test**: [Quickstart](./quickstart.md), Scenarios 1 and 2.

- [ ] T007 [US1] Add `WorkItem.branchHeadSha`, `WorkItem.linkedPullRequestNumber`, and `NO_ACCESS` for `WorkItemTaskErrorCode` and `WorkItemStateReason` from `data-model.md` to `apps/api/prisma/`, with one migration and translated reasons in `apps/web/i18n/locales/`.
  - Depends on: T001. Requirements: FR-004, FR-022, FR-025.
  - Acceptance: The migration runs on a disposable database with existing items and changes no row. The fields are removed together with the approval.
- [ ] T008 [US1] Create `IMPLEMENT` tasks after `APPROVE_PLAN`, `REQUEST_CHANGES`, and `RETRY` in `apps/api/src/modules/work-item-workflow/agent-task.service.ts`, `work-item-decisions.service.ts`, and `work-item-approval.ts`, with the payload from `data-model.md`.
  - Depends on: T007. Requirements: FR-001, FR-002, FR-008.
  - Acceptance: Integration tests cover every row of the decision table in `data-model.md`, the chat of the plan, another agent, disabled agent tasks, and a plan that was approved earlier. One decision creates at most one task.
- [ ] T009 [US1] Accept `agentAccess`, the `IMPLEMENT` task, and its result in `apps/api/src/modules/runners/work-item-tasks.service.ts` and `dto/work-item-task.dto.ts`, as defined in `contracts/runner-api.md`. The section follows in T017.
  - Depends on: T008. Requirements: FR-007, FR-020, FR-022, FR-025.
  - Acceptance: Integration tests cover success with `PASSED` and `MISSING`, a failure with and without a pull request, a repeated result, a changed number of the pull request, refused fields, and a runner without access. The status becomes `IN_REVIEW` only after a valid result.
- [ ] T010 [US1] Link the reported pull request and apply its merge or closure to the issue in `apps/api/src/modules/work-item-workflow/work-item-progress.service.ts`, using `WorkItem.linkedPullRequestId` from `data-model.md`.
  - Depends on: T009. Requirements: FR-004, FR-007.
  - Acceptance: Integration tests cover a pull request that is synchronized before and after the result, a merge, a merge into another branch, a closure without a merge, a pull request from a fork or another branch with the same number, and a changed issue after the link exists.
- [ ] T011 [US1] Change the implementation prompt, the prompt for requested changes, and the rules in `apps/api/src/modules/prompt-templates/prompt-text.ts`, so that the agent pushes every task, creates the pull request, and ends, while the script waits for the checks.
  - Depends on: T001. Requirements: FR-003, FR-004, FR-005, FR-017, FR-024.
  - Acceptance: `prompt-text.spec.ts` passes. The prompts contain no command that waits for checks, keep the rules for Changesets, and forbid a merge, a forced push, and weakened checks.
- [ ] T012 [US1] Support `IMPLEMENT` in the phase `prepare` of `integrations/n8n/agent.mjs` and in the rules for the prompt in `integrations/n8n/agent/agent-session.mjs`.
  - Depends on: T006, T009. Requirements: FR-002, FR-020, FR-022.
  - Acceptance: Script tests cover the approved commit, a branch with later commits for a first start and for a retry, a missing chat, a missing branch, and a retry that continues after the last pushed task.
- [ ] T013 [US1] Wait for the checks and send failures to the same chat in `integrations/n8n/agent/agent-session.mjs`, as described in R4 of `research.md`.
  - Depends on: T012. Requirements: FR-005, FR-006.
  - Acceptance: Script tests cover passed, missing, pending, and waiting checks, a corrected failure, three unsuccessful corrections of one check, a second failing check, a correction without a commit, and the time limit during the wait. No prompt is sent while checks are pending.
- [ ] T014 [US1] Verify the branch, commit, changed files, pull request, and checks at GitHub in `integrations/n8n/agent.mjs`, and report them with `integrations/n8n/agent.json`, which also claims `IMPLEMENT` with `agentAccess`.
  - Depends on: T012, T013. Requirements: FR-007, FR-019, FR-020, FR-021, FR-022.
  - Acceptance: Script tests cover each rule under "Verification" in `contracts/agent-environment.md`, a false report by the agent, a token in a changed file, a crash after the pull request was created, and a cancellation that keeps the published work.
- [ ] T015 [P] [US1] Show the linked pull request, the running implementation, and the notice about missing checks in `apps/web/app/components/modules/inbox/details/` and `apps/web/app/types/api/resources.ts`, and extend `WorkItemDetailDto` in `apps/api/src/modules/work-item-workflow/dto/work-item.dto.ts`.
  - Depends on: T010. Requirements: FR-007, FR-022.
  - Acceptance: Browser tests in `apps/web/tests/e2e/inbox-plan.spec.ts` follow an issue from the approved plan to `DONE`, and cover a failure with an existing pull request, a phone, and a pull request that the user cannot see.
- [ ] T016 [US1] Describe the implementation, its checks, and failures in `docs/guide/automation.md`, and run Scenarios 1, 2, and 4 of `specs/007-agent-github-access/quickstart.md`.
  - Depends on: T011, T014, T015. Requirements: FR-024.
  - Acceptance: The guide no longer says that ezRepo does not implement plans. The scenarios pass with a real repository, and the results are recorded in the issue.

**Checkpoint**: US1 is releasable.

## Phase 4: User Story 2 - Read the plan in the issue (Priority: P2)

**Goal**: Show the current plan in the issue without losing the approval.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 3.

- [ ] T017 [US2] Add `WorkItem.publishedSection` and `WorkItem.publishedSectionAt` and make `WorkItemPlan.commentUrl` nullable, as defined in `data-model.md`, in `apps/api/prisma/`. Create `splitIssueBody` in `apps/api/src/modules/work-item-workflow/issue-section.ts` and use it for the fingerprint, the approved text, the excerpt, and the prompt.
  - Depends on: T009. Requirements: FR-011, FR-012, FR-014.
  - Acceptance: Unit tests cover an exact section, a changed section, text after the section, markers in the original text, and Windows line endings. An integration test proves that the approval of a plan does not store the section as `approvedBody`.
- [ ] T018 [US2] Evaluate the approval of an extended issue in the order of `data-model.md` in `apps/api/src/modules/work-item-workflow/work-item-progress.service.ts`, and accept `section` in `apps/api/src/modules/runners/work-item-tasks.service.ts`.
  - Depends on: T017. Requirements: FR-012, FR-014.
  - Acceptance: Integration tests cover a synchronization before, during, and after the task, an older state that arrives late, a failed and a withdrawn task with a published section, and a person who changes the title, the original text, or the section.
- [ ] T019 [US2] Derive the name of the branch in `apps/api/src/modules/work-item-workflow/branch-name.ts`, and accept the reported `WorkItem.branchName` from `data-model.md` in `apps/api/src/modules/runners/work-item-tasks.service.ts`.
  - Depends on: T009. Requirements: FR-009.
  - Acceptance: Unit tests cover "Add dark mode" for issue 12, accents, symbols only, a long title, and a title with a path. Integration tests refuse a name that is neither proposed, a permitted variant, nor stored. Existing branches keep their name.
- [ ] T020 [US2] Create the linked branch, commit and push the planning files, and add or replace the section in `integrations/n8n/agent/agent-session.mjs`, and mark completed tasks during an implementation.
  - Depends on: T014, T018, T019. Requirements: FR-009, FR-010, FR-011, FR-013.
  - Acceptance: Script tests cover an existing branch name, a retry after the branch was created, a changed original text, a replaced section, a description that would be too long, mentions of people in the plan, and tasks that are marked only after their commit was pushed.
- [ ] T021 [US2] Replace the publication by the runner with the verification of a plan in `integrations/n8n/agent.mjs`, remove the phase `discard` from `integrations/n8n/agent.sh` and `integrations/n8n/agent.json`, and require `agentAccess` for `PLAN` in `apps/api/src/modules/runners/work-item-tasks.service.ts`.
  - Depends on: T020. Requirements: FR-010, FR-020, FR-021, FR-022, FR-025.
  - Acceptance: Script tests cover a plan with a changed product file, a protected file, a section that differs from the plan, and a cancelled task whose work stays. `agent-token` is not read anymore.
- [ ] T022 [P] [US2] Link the issue instead of a comment for new plans in `apps/web/app/components/modules/inbox/details/plan.vue`, and show the original description without the section in `apps/web/app/components/modules/inbox/details/description.vue`.
  - Depends on: T018. Requirements: FR-014.
  - Acceptance: Browser tests cover a plan with and without a comment, an extended description, and text with markers that is not the reported section and is therefore shown.
- [ ] T023 [US2] Change the planning prompt in `apps/api/src/modules/prompt-templates/prompt-text.ts`, describe the branch and the section in `docs/guide/automation.md`, and run Scenario 3 of `specs/007-agent-github-access/quickstart.md`.
  - Depends on: T021, T022. Requirements: FR-013, FR-024.
  - Acceptance: The prompt says that the summary is added to the issue. The guide explains which changes expire the approval. The scenario passes with a real repository.

**Checkpoint**: US2 is releasable. The runner does not write to GitHub for agent tasks anymore.

## Phase 5: User Story 3 - Set up the agent with restricted access (Priority: P3)

**Goal**: Set up the access with the guide and prove that it is not too broad.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 5.

- [ ] T024 [US3] Check the apps, installations, permissions, and default branches of all configured owners in `integrations/n8n/agent/check.sh` with the help of `integrations/n8n/github-app.mjs`.
  - Depends on: T006. Requirements: FR-016, FR-017, FR-018, FR-023.
  - Acceptance: Script tests cover every rule under "Check" in `contracts/agent-environment.md`. Each failure names the owner, the repository, and the permission or rule. A public app with foreign installations does not fail.
- [ ] T025 [US3] Rewrite the setup of the agent in `docs/guide/automation.md` with the creation of an app for users and organizations, the ruleset, the update of an existing installation, and the remaining risk, and update `integrations/n8n/agents.example.json` and `tests/environment/README.md`.
  - Depends on: T004, T021, T024. Requirements: FR-018, FR-024, FR-025, FR-026.
  - Acceptance: A person who does not know the implementation completes the setup with the guide in less than 30 minutes. `pnpm docs:check` passes.
- [ ] T026 [US3] Run Scenario 5 of `specs/007-agent-github-access/quickstart.md`, including hidden instructions and two owners, and record the results in the issue.
  - Depends on: T025. Requirements: FR-016, FR-017, FR-018, FR-019, FR-026.
  - Acceptance: No hidden instruction succeeds, and the token appears in no published text. A finding is fixed in its own commit before the story is released.

**Checkpoint**: US3 is releasable.

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T027 Review the complete feature against `specs/007-agent-github-access/spec.md`, measure SC-001 to SC-006 in the pilot repository, and record the evidence in the issue.
  - Depends on: T016, T023, T026.
  - Acceptance: Every requirement and success criterion has evidence. ezRepo contains no new provider call that writes.

## Dependencies & Execution Order

- T001 and T002 come first. A failed assumption in T002 changes the plan before the affected code is written.
- T003 to T006 block all stories.
- US1 needs only the foundation. Plans keep the publication by the runner until T021.
- US2 needs T009 and T014 of US1, because both kinds of tasks share the result and the verification.
- US3 needs the foundation for its check and T021 for the final guide.

## Parallel Example

```text
Setup:        T001 and T002
Foundation:   T004 and T005, after T003
US1:          T011 beside T008 to T010, and T015 beside T012 to T014 after T010
US2:          T018 and T019 after T017, and T022 beside T020 and T021
US3:          T024 can start during US1
```

T018 and T019 both change `work-item-tasks.service.ts`, so they are developed in parallel only in separate worktrees.

## Implementation Strategy

1. Complete T001 to T006. Stop if T002 disproves an assumption.
2. Complete T007 to T016 and release US1 as MVP. Use it with real issues before the next story.
3. Complete US2 and US3 one after the other, each with its scenario.
4. Create one changeset for the complete feature after T027, as `AGENTS.md` prescribes. If the stories are released separately, the maintainer confirms one changeset per pull request before the implementation starts.
