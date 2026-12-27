# Implementation Plan: Keep Repositories Up to Date

**Branch**: `claude/project-thread-pr0vey` (planning only) | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

ezRepo gains notification digests, a package update overview, and approvals for updates. It keeps its read-only provider access. A separate local runner, orchestrated by n8n, polls ezRepo for approved work, uses Renovate to create pull requests, and merges them when the policy allows it. opencode repairs a failed update only after another confirmation.

Each phase can be released on its own. The first pilot repository is ezRepo on GitHub.

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: NestJS, Prisma, CASL, `@querry-kit/nest`, Nuxt 4, Nuxt UI, `@querry-kit/nuxt`, Apprise. Outside ezRepo: n8n, Renovate, opencode

**Storage**: PostgreSQL

**Testing**: Jest for the API, the existing web tests, and browser tests for the new pages

**Target Platform**: Docker Compose deployment for ezRepo, publicly reachable. n8n and opencode run on a local network

**Project Type**: Web application with API and SPA, plus an external runner

**Performance Goals**: Import an inventory with 1,000 updates within 10 seconds. An online runner starts approved work within 2 minutes

**Constraints**: No provider writes by ezRepo, no inbound access to the local network, no commands in jobs

**Scale/Scope**: Small installations with up to about 100 repositories. Updates start with one GitHub repository

## Constitution Check

| Principle                      | Before research | After design                                                                       |
| ------------------------------ | --------------- | ---------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. ezRepo adds no provider write call and needs no new provider scope           |
| II. Authorization in the Query | Pass            | Pass. Updates, requests, and runner access are restricted in queries               |
| III. Secrets Stay Secret       | Pass            | Pass. Runner tokens are stored as hashes. Write credentials never reach ezRepo     |
| IV. Idempotent Background Work | Pass            | Pass. Deliveries, requests, and leased jobs are durable and unique                 |
| V. Tested, Explicit Contracts  | Pass            | Pass. The [runner contract](./contracts/runner-api.md) has explicit DTOs and tests |

Principle I promises users that ezRepo cannot change their repositories. An approval in ezRepo now leads to a change made by the runner. The runner is therefore opt-in, uses separate credentials, and enforces its own allowlist. `PLAN.md` and the user documentation must explain this boundary before Phase 3 is released.

## Architecture

| Component            | Responsibility                                                | Provider access                    |
| -------------------- | ------------------------------------------------------------- | ---------------------------------- |
| ezRepo               | Overview, notifications, approvals, state, history            | Read-only                          |
| n8n                  | Poll for jobs, start the matching runner step, report results | None by itself                     |
| Renovate             | Find versions, create branches and pull requests              | Read for lookup, write for updates |
| Repository workflows | Test each pull request                                        | Unchanged                          |
| opencode             | Repair one failed update after confirmation                   | Push to the update branch only     |

1. A scheduled runner step looks up new versions and sends the inventory to ezRepo.
2. A manager approves an update. ezRepo records the decision and queues a job.
3. The runner claims the job and creates the pull request.
4. ezRepo reads the check results through its normal synchronization and decides the next state.
5. The runner merges the exact commit that passed, or runs a repair rule after a failure.
6. If no rule helps, ezRepo asks whether AI may try. A result from AI always needs a merge confirmation.

ezRepo queues a targeted synchronization every 5 minutes while a request waits for checks. Webhooks shorten this further.

## Delivery Phases

| Phase | Story | Delivers                                                                                        | Verify before starting                                               |
| ----- | ----- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 1     | US1   | Delivery modes, urgent bypass, Telegram form, updated product documentation                     | Telegram delivery through the bundled Apprise                        |
| 2     | US2   | Runner registration, inventory import, Updates page, package notifications, n8n lookup workflow | Renovate lookup on GitHub with a read-only token                     |
| 3     | US3   | Approvals, jobs, merge policy, repair rules, history, n8n update workflow                       | One update through `checkedBranches`, and starting Renovate from n8n |
| 4     | US4   | AI confirmation, linked coding project, bounded session, n8n repair workflow                    | An opencode session started from n8n and visible in OpenChamber      |

Phase 3 needs a decision about Dependabot version updates in ezRepo first (assumption A-4). Otherwise, both tools open pull requests for the same packages.

## Project Structure

### Documentation (this feature)

```text
specs/001-repository-updates/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
├── contracts/runner-api.md
└── tasks.md                 # Created later by /speckit-tasks
```

### Source Code (repository root)

```text
apps/api/
├── prisma/                          # New and changed models with migrations
└── src/modules/
    ├── notifications/               # Digest, urgent bypass, Telegram
    ├── package-updates/             # Inventory and overview
    ├── update-requests/             # Approvals, state machine, jobs
    └── runners/                     # Registration, authentication, runner API
apps/web/app/
├── pages/updates/                   # Overview and request details
├── components/modules/updates/
└── composables/api/
integrations/n8n/                    # Importable workflows without credentials
docs/                                # User guide, runner setup, security boundary
```

**Structure Decision**: Keep the existing two applications. The runner is a set of n8n workflows and a Renovate configuration in `integrations/n8n`, not a third application.

## Validation Strategy

- Unit tests cover digest grouping, the state machine, version binding, and merge policy.
- API integration tests cover permissions, runner isolation, leases, and repeated results.
- Contract tests use a reduced Renovate report recorded from ezRepo.
- Browser tests cover the Updates page and all confirmations in English and German.
- The [quickstart](./quickstart.md) scenarios run against the pilot repository before each phase is released.

## Risks

| Risk                                                       | Mitigation                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Renovate changes the experimental `checkedBranches` option | Pin the version and verify the created pull request against the approval        |
| A public ezRepo instance is compromised                    | Jobs carry data only, and the runner enforces its own allowlist                 |
| Logs or changelogs contain instructions for the AI         | Restricted session, one attempt, no merge permission, manual merge confirmation |
| Weak repository tests let a broken update pass             | Updates are opt-in per repository, and major updates need a second confirmation |
| Local runner is offline                                    | Jobs stay queued, and the page shows when the runner was last seen              |

## Complexity Tracking

No constitution violations.
