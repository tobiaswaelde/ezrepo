# Feature Specification: Approve and Automate Issues and Pull Requests

**Feature Branch**: `claude/project-thread-s8nust` (planning only)

**Created**: 2026-12-29

**Status**: Accepted for task generation on 2026-12-29

**Input**: User description: "New issues get the status NEW. A dashboard lets me approve new issues and pull requests, optimized for mobile devices and built like an email inbox on the desktop. n8n fetches approved items and handles them, for example by merging a pull request or by passing a prompt to an agent in OpenChamber. Prompts are editable in ezRepo. Status is mirrored with configurable labels such as `ezrepo-approved` and `ezrepo-planned`. Each repository stores a project reference, each issue a chat reference, and issues are linked to their pull requests. Notifications summarize what is new and what was completed, and report automated status changes. n8n and OpenChamber are only reachable on the local network. n8n authenticates with API tokens whose permissions the user selects and which never exceed the user's own rights."

## Current State

ezRepo tracks issues, pull requests, security alerts, and code scanning alerts, and sends notifications immediately or as an hourly or daily digest. A local n8n runner already fetches approved package updates with a runner token (see [feature 001](../001-repository-updates/spec.md)). A repository can store the name of a coding project, used only for AI repairs of package updates. This feature covers what is missing.

## Workflow

| Status        | Meaning for an issue                             | Meaning for a pull request                  |
| ------------- | ------------------------------------------------ | ------------------------------------------- |
| `NEW`         | Waits for a decision                             | Waits for a decision                        |
| `APPROVED`    | Approved. The agent creates or revises the plan  | Approved. Merged as soon as all checks pass |
| `PLANNED`     | The plan waits for a decision                    | Not used                                    |
| `IN_PROGRESS` | Plan approved. The agent implements it           | Not used                                    |
| `IN_REVIEW`   | A pull request exists and waits for its approval | Not used                                    |
| `DONE`        | Closed or implemented                            | Merged or closed                            |
| `REJECTED`    | Will not be handled by the automation            | Will not be merged by the automation        |
| `FAILED`      | A step failed and needs a decision               | The merge failed or a check needs attention |

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Decide on new issues and pull requests in an inbox (Priority: P1)

A manager opens the inbox on a phone or a computer, reads an issue or pull request in full, and approves or rejects it. Digests say how much is new and what was completed.

**Why this priority**: Every later step starts with this decision. It is useful without a runner.

**Independent Test**: Create an issue, open the inbox at phone and desktop width, approve the issue, and see its status and history.

**Acceptance Scenarios**:

1. **Given** a tracked repository, **When** a new issue or pull request is found, **Then** it appears in the inbox with the status `NEW`.
2. **Given** a wide screen, **When** the user opens the inbox, **Then** a side list grouped by repository shows the title and the start of the description, and the selected item is shown in full beside it.
3. **Given** a phone, **When** the user taps an item, **Then** its details open on a separate page with the decision buttons always reachable, and going back restores the list position.
4. **Given** an open item, **When** the user approves or rejects it, **Then** the decision is stored with name and time and the next open item is offered.
5. **Given** an approved issue, **When** its title or description changes before planning is finished, **Then** the approval expires and the item returns to `NEW` with the reason.
6. **Given** a viewer, **When** they open the inbox, **Then** they can read the items of their repositories but cannot decide.
7. **Given** an hourly channel, **When** the digest is sent, **Then** it starts with the number of new and completed issues, pull requests, and alerts since the last digest and the number of items that wait for a decision.

---

### User Story 2 - Connect n8n with a restricted API token and mirror the status as labels (Priority: P2)

A user creates an API token with only the permissions that a tool needs. The local n8n uses such a token and mirrors the status of each item to a label at the provider.

**Why this priority**: Every automated step needs safe access. Labels are the simplest step and prove the connection.

**Independent Test**: Create a token that may only mirror labels, connect n8n, approve an issue, and find the configured label on GitHub.

**Acceptance Scenarios**:

1. **Given** a user, **When** they create an API token, **Then** only permissions and repositories that they have themselves can be selected, and the token is shown once.
2. **Given** a token, **When** its owner loses access to a repository, **Then** the token loses that access with the next request.
3. **Given** a token without a permission, **When** it is used for that permission, **Then** the request is refused.
4. **Given** any API token, **When** it is used to approve, reject, or confirm something, **Then** the request is refused.
5. **Given** a repository with automation, **When** the status of an item changes, **Then** the configured label is set and the label of the previous status is removed. Other labels stay unchanged.
6. **Given** a label that someone sets directly at the provider, **When** ezRepo reads it, **Then** the status in ezRepo does not change.

---

### User Story 3 - Merge an approved pull request (Priority: P3)

A manager approves a pull request once. It is merged when all checks of exactly this state pass.

**Why this priority**: It saves work for every pull request and needs no AI.

**Independent Test**: Approve a pull request with passing checks in the pilot repository and follow it to the merge.

**Acceptance Scenarios**:

1. **Given** an approved pull request, **When** all checks of the approved commit pass, **Then** it is merged and becomes `DONE`.
2. **Given** an approved pull request, **When** a new commit is pushed or the target branch changes, **Then** the approval expires and nothing is merged.
3. **Given** a failed check or a merge conflict, **When** the result is known, **Then** the item becomes `FAILED` with the reason and the user is notified.
4. **Given** a draft, a pull request without checks, or a pull request of a package update, **When** the user opens it, **Then** approval is unavailable and the reason is shown.

---

### User Story 4 - Let an agent plan an approved issue (Priority: P4)

After approval, the agent creates a plan with an adjustable prompt. The plan appears on the issue and in ezRepo and waits for the second approval.

**Why this priority**: It turns approved issues into reviewable plans without changing product code.

**Independent Test**: Approve a small issue in the pilot repository and receive a plan, a branch, and the status `PLANNED`.

**Acceptance Scenarios**:

1. **Given** an approved issue in a repository with a coding project, **When** the runner fetches it, **Then** the agent works in that project with the configured planning prompt.
2. **Given** a finished plan, **When** it is reported, **Then** the plan is posted on the issue, its files are on a branch for the issue, and the issue becomes `PLANNED`.
3. **Given** a plan, **When** the user requests changes with a comment, **Then** the agent revises it in the same chat.
4. **Given** an administrator, **When** they change a prompt globally or for one repository, **Then** the next task uses it, and tasks that already started keep the previous text.
5. **Given** the settings of a repository, **When** a manager selects another agent, **Then** the project field asks for the reference that this agent needs, and new tasks use this agent in a new chat.
6. **Given** an issue that contains instructions to the agent, **When** the agent follows them, **Then** it can reach neither provider credentials nor the local network.

---

### User Story 5 - Let the agent implement an approved plan (Priority: P5)

After the plan is approved, the agent implements it in the same chat. The resulting pull request is linked to the issue and waits for approval in the inbox.

**Why this priority**: It completes the workflow and depends on all other stories.

**Independent Test**: Approve a plan and follow the issue through the linked pull request to `DONE`.

**Acceptance Scenarios**:

1. **Given** an approved plan, **When** the agent finishes, **Then** a pull request exists that closes the issue, and the issue becomes `IN_REVIEW`.
2. **Given** a stored chat reference, **When** the implementation starts, **Then** it continues in the chat of the plan. If that chat no longer exists, a new one starts with the approved plan.
3. **Given** a linked pull request, **When** it is approved and merged, **Then** the issue becomes `DONE`.
4. **Given** a linked pull request, **When** the user requests changes, **Then** the agent changes the same pull request.
5. **Given** a failure or a reached time limit, **When** the task ends, **Then** the issue becomes `FAILED` and nothing runs again without the user's decision.

### Edge Cases

- ezRepo is upgraded, or a repository is added: open items are listed as `NEW`, without notifications.
- An issue was approved before automation was enabled: nothing starts. The user has to approve it again.
- An issue is closed manually: it becomes `DONE`, and a running task is stopped. If it is reopened, it becomes `NEW`.
- The description changes while the agent works: the task is stopped and the approval expires. Once a pull request exists, only a notice is shown.
- A pull request mentions an issue without being created by the workflow: the link is shown, but the status of the issue does not change.
- Two users decide at the same time: only the first decision counts, and the other user sees the current status.
- The runner stops in the middle of a step: labels and merges are repeated safely. An agent task becomes `FAILED`.
- A label name is changed: the old label is replaced with the next label update.
- The agent changes nothing, or changes files that are not allowed: the whole result is discarded and the issue becomes `FAILED`.

## Requirements _(mandatory)_

### Functional Requirements

**Status and inbox**

- **FR-001**: Every open issue and pull request of a tracked repository MUST have exactly one status. ezRepo MUST be the only source of this status.
- **FR-002**: The inbox MUST list items grouped by repository with title, start of the description, type, and age, and MUST offer views for items that need a decision, are in progress, and are finished, with filters for repository and type.
- **FR-003**: The details MUST show the full description, author, assignees, labels, milestone, dates, comments, linked items, and history. For pull requests they MUST also show branches and check status.
- **FR-004**: On narrow screens, details MUST open on their own page. All functions MUST be usable from a width of 360 pixels without horizontal page scrolling. Every item MUST have its own address for links in notifications.
- **FR-005**: Administrators and managers of a repository MUST be able to approve, reject, request changes, retry, and withdraw. Viewers MUST NOT.
- **FR-006**: An approval MUST apply only to the content that the user saw: title and description of an issue, the commit and target branch of a pull request, or the commit of a plan. When this content changes, the approval MUST expire.
- **FR-007**: Every decision and status change MUST be recorded with its time, cause, and, for decisions, the user.

**Notifications**

- **FR-008**: Channels MUST be able to subscribe to automated status changes and to items that need a decision. A change that the user makes in ezRepo MUST NOT send a notification.
- **FR-009**: Digests MUST begin with the number of new and completed entries per type since the last digest and the number of items that wait for a decision.

**API tokens**

- **FR-010**: Users MUST be able to create, list, and revoke API tokens with a name, selected permissions, all or selected repositories, and an optional expiry.
- **FR-011**: The rights of a token MUST never exceed the current rights of its owner. This MUST be checked for every request.
- **FR-012**: API tokens MUST NOT allow decisions, user or token administration, or access to stored credentials.
- **FR-013**: n8n MUST authenticate with API tokens. Existing runner tokens MUST keep working for package updates until they are revoked.

**Automation**

- **FR-014**: ezRepo MUST NOT write to any provider and MUST NOT need access to the local network. The local runner opens every connection and performs every write.
- **FR-015**: Automation MUST be disabled by default and enabled separately per repository for labels, merges, and agent tasks. Only decisions made after enabling MUST start a task.
- **FR-016**: Label names MUST be configurable globally per status. An empty name disables the label. Labels are a mirror and MUST NOT change the status.
- **FR-017**: An approved pull request MUST be merged only if its commit and target branch are the approved ones and all checks passed.
- **FR-018**: Approved work MUST be handed out as tasks that one runner reserves, reports, and that cannot run twice by accident.

**Agent tasks**

- **FR-019**: Prompts for planning, implementation, and requested changes MUST be editable globally by administrators and overridable per repository, with documented placeholders and a preview.
- **FR-020**: The agent MUST receive exactly the approved title and description. Comments MUST NOT be passed to the agent automatically.
- **FR-021**: Each repository MUST store an agent (Claude, Codex, OpenCode, or custom) with a project reference, and each issue a chat reference. The label and the help text of the project reference MUST match the selected agent.
- **FR-025**: The runner MUST map the agent and the project reference to a tool and a directory in its own configuration and MUST refuse unknown combinations. A chat MUST NOT continue with another agent.
- **FR-022**: Each decision MUST start at most one agent task with a time limit. Implementation MUST require a separate approval of the plan.
- **FR-023**: The agent MUST NOT have access to provider credentials, ezRepo tokens, or the local network. The runner MUST check and publish the result.
- **FR-024**: A pull request created by the workflow MUST be linked to its issue. Other references between pull requests and issues MUST be shown without affecting the status.

### Key Entities

- **Work item**: the workflow side of one issue or pull request, with its status, approved content, chat reference, and linked item.
- **Decision**: one user action on a work item.
- **Task**: one step for the runner: update a label, merge, plan, or implement.
- **Plan**: the text and the commit of a proposed solution for an issue.
- **Prompt template**: the text for one kind of agent task, global or for one repository.
- **API token**: a revocable credential of one user with selected permissions and repositories.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A user can open a `NEW` item from the list and decide on it with at most three taps on a phone.
- **SC-002**: A new item appears in the inbox with the next synchronization, and an online runner starts approved work within 2 minutes.
- **SC-003**: No merge and no agent task happens without a matching approval, verified in the history of every item in the pilot.
- **SC-004**: At least 5 issues in the pilot repository go from `NEW` to `DONE` without a manual change of status or labels.
- **SC-005**: ezRepo performs no provider write, verified by the absence of write calls and by using read-only credentials.
- **SC-006**: A token test for every permission shows that no token can do more than its owner or more than its selected permissions.

## Assumptions

- **A-1**: n8n is the automation. n8n, OpenChamber, and the agents (OpenCode, Claude Code, Codex, or a custom one) run only on the local network. ezRepo is public.
- **A-2**: GitHub is supported first, with ezRepo as the pilot repository. The inbox and decisions work for every provider. Automation for GitLab, Forgejo, and Gitea follows later.
- **A-3**: Decisions happen in ezRepo. Messages link to the item and contain no approval buttons.
- **A-4**: `NEW` has no label by default, so that not every new issue is changed.
- **A-5**: Rejecting an item does not close it at the provider.
- **A-6**: Package updates keep their own page and workflow. Their pull requests appear in the inbox only as a link to it.
- **A-7**: The runner of feature 001 is set up in the local network before automation is used.

## Out of Scope

- Provider writes by ezRepo.
- Decisions through Telegram buttons, API tokens, or provider labels.
- Workflow status for security and code scanning alerts. They stay tracked and are counted in digests.
- Creating, closing, or commenting on issues from the inbox, except for the plan that the runner posts.
- Merging without checks.
- Automatic approval by rules.
- Releases and deployments.
