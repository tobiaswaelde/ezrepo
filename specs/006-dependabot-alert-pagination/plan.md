# Implementation Plan: Synchronize Repositories with Dependabot Alerts

**Branch**: `claude/festive-dijkstra-276opu` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

Dependabot alerts are read with the cursor from the `Link` header instead of `page`. A permanent rejection of one alert type no longer stops the synchronization. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 6.0.3 on Node.js with the workspace's pinned versions

**Primary Dependencies**: NestJS. No new dependency

**Storage**: No schema change. `SecurityAlertSyncState` already stores availability and reason

**Testing**: Jest with a mocked provider, ESLint, type check

**Target Platform**: ezRepo API

**Project Type**: Web application, only `apps/api` changes

**Performance Goals**: One request per 100 alerts as before

**Constraints**: Read-only requests, the token is only sent to the configured instance

**Scale/Scope**: 1 source file, 1 test file

## Constitution Check

| Principle                      | Before research | After design                                                        |
| ------------------------------ | --------------- | ------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. Only `GET` requests                                           |
| II. Authorization in the Query | Pass            | Pass. Not affected                                                  |
| III. Secrets Stay Secret       | Pass            | Pass. The host of the next page is ignored. Reasons are fixed texts |
| IV. Idempotent Background Work | Pass            | Pass. Alerts are still upserted. Retry behavior stays unchanged     |
| V. Tested, Explicit Contracts  | Pass            | Pass. The tests check URLs. No DTO changes                          |

## Changes

All changes are in `apps/api/src/modules/providers/github/`.

| File                             | Change                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `github-actions.adapter.ts`      | Adds `listCursorPages` for Dependabot alerts and a helper that returns the query string of the `rel="next"` link. `request` shares its fetch and error check with it |
| `github-actions.adapter.ts`      | `readAlertKind` returns `UNAVAILABLE` for permanent 4xx errors. 401, 408, 425, rate limits, 5xx, and network errors are still thrown                                 |
| `github-actions.adapter.spec.ts` | Answers by URL. Covers rejected `page`, several pages, a foreign host in the link, a rejected later page, one rejected type, and the errors that are still thrown    |

`sync.service.ts`, `security-alert-sync.service.ts`, and the web application stay unchanged. They already handle unavailable types.

## Project Structure

### Documentation (this feature)

```text
specs/006-dependabot-alert-pagination/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md             # Created by /speckit-tasks after approval
```

There is no data model and no new contract.

**Structure Decision**: The change stays in the existing GitHub adapter.

## Delivery

Two increments, one for each user story, followed by one Changeset (`patch` for `ezrepo`).

## Risks

- The automated tests use a mocked server. A synchronization with a real GitHub account has to be checked separately.
- A rejected alert type now appears as a warning instead of a failure, so it is less prominent.
