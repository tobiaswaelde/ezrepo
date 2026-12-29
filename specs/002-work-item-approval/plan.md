# Implementation Plan: Approve and Automate Issues and Pull Requests

**Branch**: `claude/project-thread-s8nust` (planning only) | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

## Summary

ezRepo becomes the place where issues and pull requests are approved. It owns the status, the decisions, and the history. The local n8n runner fetches approved work with a restricted API token, mirrors labels, merges pull requests, and passes prompts to an agent. ezRepo stays read-only at the providers.

Each phase can be released on its own. The pilot repository is ezRepo on GitHub.

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: NestJS, Prisma, CASL, `@querry-kit/nest`, Nuxt 4, Nuxt UI, `@querry-kit/nuxt`. Outside ezRepo: n8n, Docker, OpenCode 2, OpenChamber, and optionally Claude Code or Codex

**Storage**: PostgreSQL

**Testing**: Jest for the API, Playwright for the web application, script tests for the runner

**Target Platform**: ezRepo is public. n8n, OpenCode, and OpenChamber are reachable only on the local network

**Project Type**: Web application with API and SPA, plus an external runner

**Performance Goals**: The inbox shows 500 open items within 1 second after the API response. An online runner starts approved work within 2 minutes

**Constraints**: No provider writes by ezRepo, no inbound access to the local network, no decisions with API tokens, usable from a width of 360 pixels

**Scale/Scope**: Up to about 100 repositories and one runner per repository. One agent task at a time by default

## Constitution Check

| Principle                      | Before research | After design                                                                                                    |
| ------------------------------ | --------------- | --------------------------------------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. Labels, merges, comments, and branches are written only by the runner. Comments are read on demand        |
| II. Authorization in the Query | Pass            | Pass. Work items, tasks, and API tokens are restricted in queries                                               |
| III. Secrets Stay Secret       | Pass            | Pass. Tokens are stored as hashes and shown once. Provider and agent credentials never reach ezRepo             |
| IV. Idempotent Background Work | Pass            | Pass. Tasks are durable, unique, and leased. Agent tasks are never leased twice                                 |
| V. Tested, Explicit Contracts  | Pass            | Pass. The [runner contract](./contracts/runner-api.md) and [inbox contract](./contracts/inbox-ui.md) are tested |

`PLAN.md` states that the runner never receives commands from ezRepo. An editable prompt is not a command, but an agent acts on it. Phase 4 therefore updates this section of `PLAN.md` and requires the isolated agent environment below.

## Architecture

| Component            | Responsibility                                             | Provider access    |
| -------------------- | ---------------------------------------------------------- | ------------------ |
| ezRepo               | Status, inbox, decisions, prompts, tasks, history          | Read-only          |
| n8n                  | Fetch tasks, start the matching runner script, report back | None by itself     |
| Runner scripts       | Set labels, merge, publish checked agent results           | Write, allowlisted |
| Agent in a container | Plan and implement in one chat per issue                   | None               |
| OpenChamber          | Watch OpenCode chats and intervene                         | None               |

1. The provider synchronization creates a work item with the status `NEW` for each new issue and pull request.
2. A manager approves it in the inbox. ezRepo stores the decision with a fingerprint of the content.
3. n8n reserves the task over HTTPS with its API token and starts a runner script.
4. For an issue, the agent works in a separate worktree of the linked project. The runner checks the result, pushes the branch, and posts the plan or opens the pull request.
5. n8n reports the result, the chat reference, and the pull request. ezRepo sets the next status.
6. The runner updates the label. The next synchronization confirms merges and closed issues.

### Status and approvals

- ezRepo is the only source of the status. Labels are written, never interpreted.
- An approval stores the fingerprint of the approved content. The synchronization compares it and withdraws outdated approvals.
- The task contains the approved title and description. The agent therefore never works with a text that was changed after the approval, even before the next synchronization.
- Decisions are accepted only from a signed-in session, never from an API token.

### API tokens

- A token belongs to one user. For every request, ezRepo calculates the current rights of the user and reduces them to the permissions and repositories of the token.
- Routes accept API tokens only if they declare the required permission. All other routes refuse them.
- Runner permissions can be given only by a system administrator and need an assigned runner. A runner can use several tokens, for example one per n8n workflow.
- Existing `ezrepo_runner_` tokens keep their rights for package updates and receive no new ones. MCP tokens stay unchanged.

### Agent isolation

The issues of a public repository are written by strangers, and the prompts come from a public ezRepo instance. Reading an issue before approving it reduces the risk but does not remove it. The agent therefore gets a shell only in this environment:

- The agent of the repository (OpenCode, Claude Code, Codex, or a custom script) runs in its own container, OpenCode with its own OpenChamber instance if needed. It sees only the worktrees of linked projects.
- ezRepo stores the agent and a project name. The runner decides which command and directory belong to them, so ezRepo can never select a path or command.
- The container reaches the model provider and package registries through an allowlist. It cannot reach the local network or ezRepo.
- It holds no provider credential. The runner outside the container reads the changed files, applies the checks of the AI repair script, commits, and pushes.
- The runner discards results with changes to workflows, agent configuration, or symbolic links, unless its own local configuration allows the path.
- The model credential in the container is the remaining secret. It should be a separate key with a spending limit.

This means that the agent does not create issues, branches, or pull requests itself. It writes the plan and the code, and the runner publishes them. The default prompts describe this split.

## Delivery Phases

| Phase | Story | Delivers                                                                                          | Verify before starting                                                           |
| ----- | ----- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1     | US1   | Work items, inbox, decisions, expiry, history, new events, counts in digests                      | None                                                                             |
| 2     | US2   | API tokens, runner access with tokens, label names, label tasks, n8n workflow                     | A complete package update with the real runner (T024 of feature 001)             |
| 3     | US3   | Merge tasks for approved pull requests                                                            | Rejection of a merge with a changed commit at GitHub                             |
| 4     | US4   | Prompts, agent, project and chat reference, plan tasks, plan approval, isolated agent environment | Follow-up prompt in an existing session, network limits, branch linking (R5, R6) |
| 5     | US5   | Implementation tasks, linked pull requests, requested changes for pull requests                   | Five reviewed plans from Phase 4                                                 |

Phase 1 is useful without n8n. Phases 2 to 5 depend on the runner in the local network.

## Project Structure

### Documentation (this feature)

```text
specs/002-work-item-approval/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
├── contracts/
│   ├── inbox-ui.md
│   └── runner-api.md
└── tasks.md                 # Ordered implementation tasks
```

### Source Code (repository root)

```text
apps/api/
├── prisma/                          # New and changed models with migrations
└── src/modules/
    ├── api-tokens/                  # Tokens, permissions, guard
    ├── work-item-workflow/          # Status, decisions, expiry, tasks
    ├── prompt-templates/            # Global and repository prompts
    ├── notifications/               # New events and digest counts
    ├── providers/                   # Read comments on demand
    └── runners/                     # Task routes, access with API tokens
apps/web/app/
├── pages/inbox/[[id]].vue           # List and selected item, on narrow screens one of both
├── components/modules/inbox/{list,details,decision}/
└── components/modules/{api-tokens,prompts}/
integrations/n8n/                    # Label, merge, and agent workflows and scripts
docs/                                # Inbox, API tokens, automation, agent isolation
```

**Structure Decision**: Keep the two applications and the runner in `integrations/n8n`. The name `work-item-workflow` avoids a conflict with the existing `work-items` module.

## Validation Strategy

- Unit tests cover the status transitions, fingerprints, prompt placeholders, and permission reduction.
- API integration tests cover isolation between repositories, every token permission, concurrent decisions, and repeated results.
- A test lists all API routes and fails if a route accepts API tokens without a declared permission.
- Browser tests cover the inbox at 360, 768, and 1440 pixels in English and German.
- Script tests cover label changes, refused merges, and discarded agent results against a local server.
- The [quickstart](./quickstart.md) runs against the pilot repository before each phase is released.

## Risks

| Risk                                                   | Mitigation                                                                               |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Instructions hidden in an issue control the agent      | Approval of the visible text, isolated container, checked result, two later approvals    |
| A compromised ezRepo instance sends harmful prompts    | Runner allowlist, no local network or credentials for the agent, local time limit        |
| A pushed branch runs repository workflows with secrets | No changes to workflows. The setup guide explains secrets in workflows for pull requests |
| A stolen API token                                     | Selected permissions and repositories, expiry, last use, no decisions, revocation        |
| The provider synchronization is late                   | Tasks contain the approved text, and the runner checks the commit before a merge         |
| An agent changes its interface                         | Pinned versions. One small adapter per agent in the runner                               |
| Many old issues make the inbox unusable                | Grouping, filters, and rejecting several selected items at once                          |

## Complexity Tracking

No constitution violations.
