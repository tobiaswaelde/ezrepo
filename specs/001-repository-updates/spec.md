# Feature Specification: Keep Repositories Up to Date

**Feature Branch**: `claude/project-thread-pr0vey` (planning only)

**Created**: 2026-12-27

**Status**: Accepted for task generation on 2026-12-27

**Input**: User description: "ezRepo is an overview of repositories from GitHub, GitLab, and Forgejo. It tracks workflow runs, issues, pull requests, and security vulnerabilities, all read-only, and sends notifications for new entries, for example once per hour, including when a package has a new version. Later, package updates run after confirmation, preferably in ezRepo itself. Each repository's own workflows test them. n8n starts a task in a linked opencode/openchamber project. The process avoids AI and falls back to it only when an automatic update has problems, after another confirmation. Long-term goal: keep repositories up to date."

## Current State

ezRepo 1.0.1 already tracks workflow runs, issues, and pull requests for GitHub, GitLab, Forgejo, and Gitea, and security alerts for GitHub and GitLab. It already notifies about new entries, one message per event. This feature covers only what is missing.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Receive one digest instead of many messages (Priority: P1)

A user chooses per notification channel whether events arrive immediately, hourly, or daily. Urgent security alerts still arrive immediately.

**Why this priority**: It completes the overview, needs no new service, and keeps later package notifications from flooding the user.

**Independent Test**: Set a channel to hourly, trigger several events, and confirm that one grouped message arrives.

**Acceptance Scenarios**:

1. **Given** an hourly channel, **When** five subscribed events occur in one hour, **Then** the user receives one message grouped by repository with a link for each event.
2. **Given** an hourly channel, **When** a critical or high security alert opens, **Then** it is delivered immediately and is not repeated in the digest.
3. **Given** an hourly channel, **When** no event occurs, **Then** no message is sent.
4. **Given** an existing channel, **When** ezRepo is upgraded, **Then** the channel keeps delivering immediately.
5. **Given** a bot token and a chat ID, **When** the user creates a Telegram channel, **Then** a test message arrives in that chat.

---

### User Story 2 - See which packages are outdated (Priority: P2)

A user opens an Updates page that lists available package updates per repository and is notified when a new version appears.

**Why this priority**: It delivers the missing part of the overview and is the basis for every later update.

**Independent Test**: Submit an inventory for one repository and confirm that the list, filters, and notification match it.

**Acceptance Scenarios**:

1. **Given** a repository with outdated packages, **When** its inventory is refreshed, **Then** the page shows package, current version, new version, update type, and source file.
2. **Given** the first inventory of a repository, **When** it is stored, **Then** no notification is sent.
3. **Given** a known update, **When** the same version is reported again, **Then** no second notification is sent.
4. **Given** an open vulnerability that an available update fixes, **When** the user opens the page, **Then** that update is marked as a security update and listed first.
5. **Given** a user without access to a repository, **When** they open the page, **Then** that repository's packages are not visible.
6. **Given** an inventory older than 48 hours, **When** the user opens the page, **Then** the data is marked as outdated.

---

### User Story 3 - Apply an approved update without AI (Priority: P3)

A user approves an update in ezRepo. A separate runner creates a pull request, the repository's own workflows test it, and it is merged according to the merge policy.

**Why this priority**: It turns the overview into maintained repositories. It depends on User Story 2.

**Independent Test**: Approve a patch update in a pilot repository and follow it to the merged pull request.

**Acceptance Scenarios**:

1. **Given** an available patch update, **When** a manager approves it and its checks pass, **Then** it is merged and shown as completed.
2. **Given** an available major update, **When** its checks pass, **Then** it is merged only after a second confirmation.
3. **Given** failed checks and a matching repair rule, **When** the rule runs, **Then** its result is pushed to the same pull request and the checks run again.
4. **Given** checks that still fail after the rules ran, **When** the result is known, **Then** the update is shown as "Needs help" with a link to the failed check and nothing is merged.
5. **Given** a repository without checks, **When** the user opens its updates, **Then** approval is unavailable and the reason is shown.
6. **Given** a runner that is offline, **When** an update is approved, **Then** the approval stays queued and the page shows when the runner was last seen.
7. **Given** a viewer, **When** they open an update, **Then** they cannot approve it.

---

### User Story 4 - Use AI only for a failed update (Priority: P4)

For an update that needs help, the user can allow one AI repair attempt in the coding project linked to the repository.

**Why this priority**: It handles the few updates that fixed rules cannot repair. It depends on User Story 3.

**Independent Test**: Allow a repair for a deliberately broken update in a pilot repository and confirm the bounded attempt and the final merge confirmation.

**Acceptance Scenarios**:

1. **Given** an update that needs help, **When** the user has not confirmed AI use, **Then** no AI runs.
2. **Given** a confirmed attempt, **When** it changes the pull request and the checks pass, **Then** the update waits for the user's merge confirmation.
3. **Given** a confirmed attempt, **When** it fails or reaches its time limit, **Then** the update returns to "Needs help" and no further attempt starts.
4. **Given** a repository without a linked coding project, **When** an update needs help, **Then** AI repair is unavailable and the reason is shown.

### Edge Cases

- A newer version appears after approval: the approval covers only the approved versions. The newer version needs a new approval.
- The pull request changes after its checks passed: the new state must be checked again before a merge.
- The pull request is merged or closed manually: ezRepo records the outcome and stops the update.
- The runner stops in the middle of a step: the step becomes available again and does not create a second pull request.
- An approval is given twice, for example in two browser tabs: only one update starts.
- A digest contains more events than one message can hold: it lists the first events and links to the rest.
- A user loses manager access after approving: steps that have not started are cancelled.

## Requirements _(mandatory)_

### Functional Requirements

**Digest and channels**

- **FR-001**: Users MUST be able to choose immediate, hourly, or daily delivery per notification channel. Hourly digests are sent at the full hour and daily digests at 08:00 server time. Existing channels MUST stay immediate.
- **FR-002**: A digest MUST group events by repository, contain each event once, and be skipped when empty.
- **FR-003**: Critical and high security alerts MUST bypass the digest. Exposed secrets that a provider does not rate count as high. The user MUST be able to change this severity threshold per channel.
- **FR-004**: Telegram MUST be available as a guided channel type.

**Package overview**

- **FR-005**: The system MUST show available updates per repository with package, current version, new version, update type, and source file.
- **FR-006**: The system MUST notify subscribed channels once per repository, package, and new version, and MUST stay silent for the first inventory of a repository.
- **FR-007**: The system MUST mark updates that fix an open vulnerability and list them first.
- **FR-008**: The system MUST mark inventories older than 48 hours as outdated.

**Approved updates**

- **FR-009**: ezRepo MUST NOT write to any provider. A separate, opt-in runner with its own credentials performs every write.
- **FR-010**: The runner MUST work without being reachable from the internet or from ezRepo.
- **FR-011**: Administrators and managers of a repository MUST be able to approve, cancel, and confirm updates. Viewers MUST NOT.
- **FR-012**: Patch and minor updates of a repository MUST be approvable as one bundle. Major updates MUST be approved individually.
- **FR-013**: An approval MUST be bound to exact versions, and every approval and confirmation MUST record who gave it and when.
- **FR-014**: Approved patch and minor updates MUST merge automatically after all checks of the current pull request state pass. Major updates and updates changed by AI MUST wait for a second confirmation.
- **FR-015**: Failed checks MUST first be handled by repair rules configured for the repository. Rules MUST NOT use AI, and each rule runs at most once per update.
- **FR-016**: Updates MUST be unavailable for repositories without checks or without opt-in.
- **FR-017**: Every step MUST be safe to repeat and MUST appear in a history visible to users with access to the repository.
- **FR-018**: The user MUST be notified when an update needs help or a confirmation, and when it is completed.

**AI fallback**

- **FR-019**: AI MUST run only for an update that needs help and only after a separate confirmation for that update.
- **FR-020**: An AI attempt MUST be limited to one per update and to a configurable time, 30 minutes by default.
- **FR-021**: An AI attempt MUST only change the update's own pull request and MUST NOT be able to merge or to read other credentials.

### Key Entities

- **Notification channel**: gains a delivery mode and an urgent severity threshold.
- **Package update**: an available version of one package in one repository, with update type and source file.
- **Update request**: one approved package update or bundle, with its exact versions, state, pull request, approvals, and history.
- **Update job**: one step of an update request that the runner performs and reports.
- **Runner**: a registered external worker with its own revocable credential and allowed repositories.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A channel in hourly mode sends at most one non-urgent message per hour.
- **SC-002**: A new package version is visible and included in a notification within 25 hours of its release.
- **SC-003**: Approving a patch or minor update takes one action, and no further action is needed when its checks pass.
- **SC-004**: At least 80% of approved patch and minor updates in the pilot repositories complete without AI and without manual code changes.
- **SC-005**: No merge happens without passed checks and the required approval, verified for every merged update in its history.
- **SC-006**: ezRepo performs no provider write, verified by the absence of write calls and by using read-only credentials.

## Assumptions

The maintainer accepted these assumptions on 2026-12-27.

- **A-1 Update engine**: Renovate finds versions and creates pull requests instead of a custom implementation.
- **A-2 Merge policy**: FR-014 describes the intended policy.
- **A-3 Bundling**: FR-012 describes the intended granularity.
- **A-4 Dependabot**: Version updates by Dependabot are turned off in repositories that opt in, to avoid duplicate pull requests. Security alerts stay on.
- **A-5 Confirmation**: Confirmation happens in ezRepo. Telegram messages link to ezRepo and contain no approval buttons.
- **A-6 Pilot**: ezRepo itself on GitHub is the first and only pilot repository. Updates for GitLab and Forgejo repositories follow later.
- **A-7 Hosting**: ezRepo is publicly reachable. n8n is reachable only on a local network. opencode also runs locally.

## Out of Scope

- The package inventory and updates for GitLab, Forgejo, and Gitea repositories. The design must not prevent them.
- Security alerts for Forgejo and Gitea.
- Provider writes by ezRepo, including approval buttons that call a provider directly.
- Approval through Telegram buttons.
- Updates for repositories without checks.
- Automatic updates without any approval.
- Release, publishing, or deployment of updated repositories.
