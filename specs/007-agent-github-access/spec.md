# Feature Specification: Agent with Access to GitHub

**Feature Branch**: `313-give-the-coding-agent-access-to-github-and-let-it-publish-its-work`

**Created**: 2026-12-30

**Status**: Draft

**Input**: User description: "Give the coding agent access to GitHub and let it publish its own work. ezRepo starts an implementation after the approval of a plan. While planning, the agent creates the branch and writes the problem, plan, and tasks to the issue without revoking the approval. ezRepo itself stays read-only."

This specification changes [Work Item Approval](../002-work-item-approval/spec.md). See [Replaced requirements](#replaced-requirements).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Let the agent publish an implementation (Priority: P1)

After the user approves a plan, the agent implements it, publishes every completed task, opens a pull request, and repairs it until all checks pass. The user gets a pull request that is ready for review.

**Why this priority**: Approved plans currently lead to nothing. This story completes the path from an issue to a pull request, and it also works with the current planning.

**Independent Test**: Approve a plan with at least two tasks in the pilot repository. Follow the issue to `IN_REVIEW` and compare the commits of the pull request with the tasks.

**Acceptance Scenarios**:

1. **Given** an issue in the status `PLANNED`, **When** the user approves the plan, **Then** exactly one implementation starts, based on the approved commit and in the chat of the plan.
2. **Given** a running implementation, **When** the agent completes a task, **Then** the task has its own commit on the branch before the next task begins.
3. **Given** completed tasks, **When** the agent publishes its work, **Then** exactly one pull request exists that closes the issue.
4. **Given** a pull request with a failed check, **When** the failure comes from the changes of the agent, **Then** the agent corrects the affected place and waits for the checks of the new commit.
5. **Given** a pull request whose checks have all passed, **When** the agent finishes, **Then** the issue becomes `IN_REVIEW` and links to the pull request.
6. **Given** checks that still fail after the allowed attempts, **When** the agent stops, **Then** the issue becomes `FAILED` with the reason, and the pull request stays open and linked.
7. **Given** a linked pull request, **When** the user requests changes, **Then** the agent updates the same pull request.

---

### User Story 2 - Read the plan in the issue (Priority: P2)

While planning, the agent creates a branch with the usual name of GitHub and adds the problem, plan, and tasks to the description of the issue. Everyone who opens the issue sees the current plan.

**Why this priority**: It makes the plan easier to find. The current comment already contains the same information, so the workflow is usable without this story.

**Independent Test**: Approve an issue. Check the name of the branch, the planning files, and the description, and confirm that the issue becomes `PLANNED` without a new approval.

**Acceptance Scenarios**:

1. **Given** the approved issue 12 with the title "Add dark mode", **When** the agent starts planning, **Then** it creates the branch `12-add-dark-mode`, linked to the issue.
2. **Given** a finished plan, **When** the agent publishes it, **Then** the planning files are on this branch, and the description contains the unchanged original text followed by the problem, plan, and tasks.
3. **Given** a description that the agent extended, **When** ezRepo synchronizes the issue, **Then** the approval stays valid and the issue becomes `PLANNED`.
4. **Given** an extended description, **When** a person changes the original text or the added section, **Then** the approval expires as before, unless a pull request is already linked.
5. **Given** a plan, **When** the user requests changes, **Then** the agent replaces the added section instead of adding a second one.
6. **Given** a running implementation, **When** a task is completed, **Then** the description shows the task as completed, and the approval stays valid.

---

### User Story 3 - Set up the agent with restricted access (Priority: P3)

An administrator gives the agent access to selected repositories only. A check shows whether the access is sufficient and not too broad.

**Why this priority**: Existing environments with access can already use the other stories. New installations need this story, and it limits the damage of hidden instructions in an issue.

**Independent Test**: Set up a new environment with the guide only, run the check, and repeat it with access that is missing, too broad, or allowed to change workflows.

**Acceptance Scenarios**:

1. **Given** a new environment, **When** the administrator follows the guide, **Then** the agent can publish to the selected repositories and the check succeeds.
2. **Given** access to an additional repository, to workflows, or to a protected default branch, **When** the check runs, **Then** it fails and names the excessive permission.
3. **Given** repositories of a user and of an organization, **When** the administrator sets up the access for both, **Then** each task uses only the access of its owner.
4. **Given** missing or expired access, **When** a task starts, **Then** it fails before the agent changes anything, and the issue shows the reason.
5. **Given** an issue with hidden instructions, **When** the agent follows them, **Then** it reaches neither other repositories, nor ezRepo, nor the local network, and cannot change the default branch.

### Edge Cases

- A person pushes to the branch while the agent works: the agent does not overwrite the commit. If it cannot continue safely, the issue becomes `FAILED`.
- The name of the branch is already used by other work: the agent uses a free variant of the name and reports it.
- The title has no letters or digits that a branch can contain: the name consists of the number and a neutral word.
- The user withdraws the approval, or the issue is closed during a task: the agent stops. Published commits, the pull request, and the added section stay, and the history says so.
- The task ends between two published tasks: a retry continues after the last published task.
- The runner stops after the pull request was created, but before it reported the result: a retry finds the pull request instead of creating another one.
- No check exists for the pull request: the issue becomes `IN_REVIEW` with a notice that nothing was checked.
- A check waits for a person, or fails for a reason outside of the changes: the agent stops and reports it.
- The original text already contains something that looks like an added section: it is part of the content that the user approves and is never ignored.
- The extended description would exceed the limit of GitHub: the section contains a shortened plan and a link to the files.

## Requirements _(mandatory)_

### Functional Requirements

**Implementation**

- **FR-001**: The approval of a plan MUST start exactly one implementation if agent tasks are enabled for the repository. Plans approved before this feature is available MUST NOT start one.
- **FR-002**: The implementation MUST be based on the approved commit and continue the chat of the plan, or start a new chat with the approved plan if that chat is not available.
- **FR-003**: The agent MUST publish each completed task as a separate commit before it starts the next one.
- **FR-004**: The agent MUST create at most one pull request per issue, linked so that merging it closes the issue. Later work MUST update this pull request.
- **FR-005**: The agent MUST wait for the checks of the latest commit. For failures that its changes cause, it MUST correct only the affected place and MUST NOT weaken or skip checks.
- **FR-006**: The agent MUST stop after three different unsuccessful corrections of the same check, or when the time limit of the repository is reached. The time limit includes waiting for checks.
- **FR-007**: The issue MUST become `IN_REVIEW` only when the pull request is linked and no check of its latest commit failed or is pending. Otherwise it MUST become `FAILED` with the reason.
- **FR-008**: A requested change to an implementation MUST start one task that updates the same pull request.

**Planning**

- **FR-009**: The agent MUST create the branch for an issue with the naming scheme of GitHub: the number of the issue followed by its title in lowercase, separated by hyphens. ezRepo MUST store and show the name that was actually used.
- **FR-010**: The agent MUST publish the planning files as a commit on this branch.
- **FR-011**: The agent MUST add the problem, plan, and tasks as one marked section below the original description and MUST NOT change the original text.
- **FR-012**: The approval MUST stay valid only if the original text and title are unchanged and the added section is the one that the agent reported. Every other change MUST expire the approval as before.
- **FR-013**: The section MUST be replaced after a revision of the plan, and its tasks MUST be marked as completed during the implementation.
- **FR-014**: The user MUST approve the plan that ezRepo stores together with its commit. The section in the issue is a copy and MUST NOT be used as the source of an approval or as instructions to the agent.

**Access and safety**

- **FR-015**: ezRepo MUST stay read-only and MUST NOT receive, store, or send the credential of the agent.
- **FR-016**: The credential of the agent MUST be limited to the selected repositories and to code, issues, pull requests, and reading checks. It MUST NOT allow changes to workflows, settings, or secrets, and it MUST be separate from the credential of the runner.
- **FR-017**: The agent MUST NOT be able to change a protected default branch, and MUST NOT merge, enable an automatic merge, or overwrite published commits.
- **FR-018**: The agent MUST NOT reach ezRepo, the local network, or public hosts that the administrator did not allow.
- **FR-019**: The credential MUST NOT appear in commits, issues, pull requests, results, or logs. The runner MUST replace it in everything that it reports.
- **FR-020**: Before a task starts, the runner MUST verify that access exists for this repository. Before a result counts as successful, it MUST verify the branch, the commit, and the pull request at the provider itself instead of trusting the report of the agent.
- **FR-021**: A result with changes to workflows or to the configuration of agents MUST become `FAILED`, unless the local configuration of the runner allows the path.
- **FR-022**: A cancelled or failed task MUST keep the published work and MUST show the user what exists.
- **FR-023**: The environment in the repository MUST offer a check that fails if access is missing or exceeds FR-016 to FR-018.
- **FR-024**: The built-in prompts, the guide, and the product architecture MUST describe the new division of work, including the remaining risk of hidden instructions.
- **FR-025**: Existing installations MUST NOT give the agent access without an action of the administrator. Until then, new agent tasks MUST fail with a reason that names the missing setup.
- **FR-026**: The environment MUST offer a guided setup that fills in the required permissions, and MUST support separate access for each owner of repositories. The credential MUST belong to the operator of the runner and MUST NOT be shared between installations of ezRepo.

### Replaced requirements

| Requirement of specification 002                | Change                                                                                             |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| FR-006, for the content of an issue             | The section added by the agent does not expire the approval (FR-012)                               |
| FR-014, for writes of agent tasks               | The agent writes to the provider. The runner still starts, checks, and reports every task (FR-020) |
| FR-023                                          | The agent gets a restricted credential (FR-016 to FR-021)                                          |
| Edge case "the whole result is discarded"       | Published work stays (FR-022)                                                                      |
| User Story 5 and its tasks T028, T029, and T030 | User Story 1 of this specification                                                                 |

### Key Entities

- **Implementation task**: The work that one approval of a plan starts, with the approved commit, chat, result, and reason of a failure.
- **Branch of an issue**: The name that the agent used, and its last commit that ezRepo knows.
- **Added section**: The problem, plan, and tasks in the description of an issue, and the version that the agent reported last.
- **Linked pull request**: The one pull request that belongs to an issue, with the result of its checks.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In the pilot repository, at least 5 issues go from the approval of the plan to `IN_REVIEW` without a manual commit, push, or pull request.
- **SC-002**: 100% of the completed tasks in these pull requests have their own commit.
- **SC-003**: No issue in `IN_REVIEW` has a failed or pending check at the time of the change.
- **SC-004**: No approval expires because of a description that the agent wrote, and every change by a person to an approved text expires it.
- **SC-005**: In a test with hidden instructions, the agent changes no other repository, no workflow, and no default branch, and the credential appears in no published text.
- **SC-006**: An administrator sets up the access with the guide in less than 30 minutes, and the check detects every tested excessive permission.

## Assumptions

- The feature supports GitHub, like the current agent tasks. GitLab, Forgejo, and Gitea are out of scope.
- There is one way of working: the agent publishes its own work. Publishing by the runner is removed and not kept as an option.
- The two approvals stay: one for the issue and one for the plan. Merging still needs a separate approval in the inbox.
- The existing time limit per repository is sufficient, because administrators can raise it for slow checks.
- The user accepts that an agent with access can publish text that a person did not check first. The restricted credential, the protected default branch, and the later review limit this risk.
- Default branches of the repositories are protected. The guide requires it, and the check verifies it.
- Some existing environments may already give the agent access in their own way. They have to change to the access described here.
- Issues that were planned before this feature keep their branch and comment. Their implementation uses the existing branch.
