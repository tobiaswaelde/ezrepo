# Implementation Plan: Agent with Access to GitHub

**Branch**: `313-give-the-coding-agent-access-to-github-and-let-it-publish-its-work` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

The agent gets a short-lived token of a GitHub App that is valid for one repository. It publishes commits and the pull request itself. A script beside the agent performs every step that must not depend on a language model: it creates the branch, writes the section in the issue, waits for the checks, and limits the corrections. Each operator creates the app from a prepared manifest, one per owner of repositories. The runner outside of the container issues the token and verifies the result at GitHub before ezRepo changes a status.

ezRepo creates `IMPLEMENT` tasks, recognizes the section that the agent added to an issue, and links the pull request. It stays read-only and never sees the token.

## Technical Context

**Language/Version**: TypeScript 6.0.3 on Node.js 24. Runner scripts use plain JavaScript modules and Bash.

**Primary Dependencies**: Nest, Prisma, Nuxt, and `@querry-kit`, all existing. The container of the agent gets the GitHub CLI. No new npm package.

**Storage**: PostgreSQL through Prisma, with one additive migration

**Testing**: Jest unit and integration tests, script tests with a fake GitHub API and fake agents (`agent-script.spec.ts`), Playwright for the inbox, and the environment in `tests/environment` with a real repository

**Target Platform**: Linux host with Docker 28 or later for the runner, and the existing ezRepo containers

**Project Type**: Web application with API, plus runner scripts and n8n workflows

**Performance Goals**: An online runner starts approved work within 2 minutes. Waiting for checks uses no model tokens.

**Constraints**: ezRepo never writes to GitHub. The token is valid for at most 1 hour, so it must be renewed during a task. The description of an issue has a maximum length at GitHub.

**Scale/Scope**: One agent task at a time per host, as before. About 20 changed files in the API, 5 in the web application, and 8 in the integration.

## Constitution Check

| Principle                    | Before research | After design                                                                                                  |
| ---------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------- |
| I. Read-Only Provider Access | Pass            | Pass. Only the agent environment writes. ezRepo has no new provider call that changes something               |
| II. Authorization in Query   | Pass            | Pass. The same permission `runner:agent` and the same item restrictions apply                                 |
| III. Secrets Stay Secret     | Pass            | Pass. ezRepo never receives the private key or a token. Tokens expire, are revoked, and are removed from logs |
| IV. Idempotent Work          | Pass            | Pass. One task per decision. Branch, section, and pull request are searched before they are created           |
| V. Tested, Explicit Contract | Pass            | Pass. New DTO fields, script tests, and browser tests are part of every phase                                 |

`PLAN.md` says that the agent has no provider credentials. The maintainer approved the change of this rule with the specification. The implementation updates `PLAN.md` in the first phase, before the access exists.

## Design

### Division of work

| Step                                           | ezRepo | Runner, outside | Script beside the agent | Agent |
| ---------------------------------------------- | ------ | --------------- | ----------------------- | ----- |
| Create the task and its prompt                 | x      |                 |                         |       |
| Issue, renew, and revoke the token             |        | x               |                         |       |
| Create the branch                              |        |                 | x                       |       |
| Write the planning files and the plan          |        |                 |                         | x     |
| Commit the planning files, add the section     |        |                 | x                       |       |
| Commit and push tasks, create the pull request |        |                 |                         | x     |
| Wait for checks, ask for corrections           |        |                 | x                       |       |
| Correct a failure                              |        |                 |                         | x     |
| Verify the result at GitHub                    |        | x               |                         |       |
| Change the status                              | x      |                 |                         |       |

The script and the agent share the container and the token, so the script is a convenience and no security boundary. Only the limits of the token, the rules of the repository, and the verification by the runner are relied on.

### Implementation

1. `APPROVE_PLAN`, a retry, and requested changes for a pull request create an `IMPLEMENT` task.
2. The runner verifies the access and the branch. The first implementation needs exactly the approved commit. A retry accepts later commits if the approved commit is one of their ancestors.
3. The agent works in the chat of the plan, pushes each task, creates the pull request, and ends.
4. The script waits for the checks. After a failure, it sends the names of the failed jobs and steps and their annotations to the same chat. It stops after three corrections of the same check, or when a correction created no commit.
5. The runner verifies the branch, commit, pull request, changed files, and checks. ezRepo links the pull request and shows `IN_REVIEW`.

### Section in the issue

The section stands between two markers at the end of the description. The runner reads the final description from GitHub and reports the section and the time of the change. ezRepo removes a section from the description only if it is identical to the reported one, and compares the rest with the approved text. See [data-model.md](./data-model.md#recognize-the-section).

Every decision stores the text of the issue without the section. Today, `WorkItemDecisionsService.record` stores the complete current description. Without this change, a plan would become part of the approved request.

### Security

- The token allows only one repository and `contents`, `issues`, `pull_requests` (write), and `actions`, `checks`, `statuses`, `metadata` (read).
- A ruleset for the default branch restricts updates and does not list the app as an exception. This also prevents a merge by the agent, which a rule for direct pushes alone does not.
- The gateway additionally allows `github.com` and `api.github.com`. This is a further way to send data out, for example with a foreign token inside a hidden instruction. The guide names this remaining risk.
- Workflows that start with a push run code of the agent. The existing warning about their secrets becomes more important, because pushes now happen during the work.

## Project Structure

### Documentation (this feature)

```text
specs/007-agent-github-access/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── agent-environment.md
│   └── runner-api.md
└── tasks.md              # Created by speckit-tasks
```

### Source Code (repository root)

```text
apps/api/prisma/                                   # Fields, enum values, one migration
apps/api/src/modules/work-item-workflow/           # Tasks, section, linked pull request, decisions
apps/api/src/modules/runners/                      # Claim, result, script tests
apps/api/src/modules/prompt-templates/             # Built-in prompts
apps/web/app/components/modules/inbox/details/     # Linked pull request, branch, plan
apps/web/i18n/locales/                             # New texts in all existing languages
integrations/n8n/agent.sh, agent.mjs, agent.json   # Token, verification, task kinds
integrations/n8n/github-app.mjs                    # New: selects the app of the owner and issues tokens
integrations/n8n/setup-github-app.mjs              # New: creates an app from a manifest
integrations/n8n/agent/                            # GitHub CLI, session script, allowlist, check
docs/guide/automation.md, PLAN.md                  # Guide and architecture
```

**Structure Decision**: The feature extends the existing modules and scripts. The only new files are the two scripts for the app, the function for the section with its test, and the migration.

## Delivery Phases

| Phase | Story | Delivers                                                                                            | Verify first                |
| ----- | ----- | --------------------------------------------------------------------------------------------------- | --------------------------- |
| 1     | -     | GitHub Apps per owner, setup with a manifest, token in the container, renewal, updated architecture | R1, R3, R6 in `research.md` |
| 2     | US1   | `IMPLEMENT` tasks, checks loop, verification, linked pull request                                   | R4                          |
| 3     | US2   | Branch name, planning commit, section, approval without the section                                 | R2, R5                      |
| 4     | US3   | Complete check of the access, guide, test with hidden instructions                                  | -                           |

Until phase 3 is finished, the runner publishes plans as before. Each phase can be released separately.

## Risks

| Risk                                                         | Response                                                                                     |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Hidden instructions let the agent publish harmful code       | Two approvals, one repository per token, restricted default branch, review before the merge  |
| A synchronization sees the section before it is reported     | The approval is not evaluated while the task runs, and older states of the issue are ignored |
| The setup of a GitHub App takes longer than a personal token | A manifest fills in the permissions, and the check names each wrong one                      |
| Rulesets are not available for a private repository          | The check fails and explains it. A required review is the documented alternative             |
| An old runner takes a new task                               | ezRepo ends the task with `NO_ACCESS` if the runner does not announce the access             |

## Complexity Tracking

No violation of the constitution.
