# Implementation Plan: Reject Non-String Search and Name Values

**Branch**: `290-api-answers-non-string-search-and-name-values-with-500-instead-of-400` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

The `@Transform` functions trim only strings and pass other values on to `@IsString()`. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: NestJS, class-validator, class-transformer. No new dependency

**Storage**: No schema change

**Testing**: Jest, ESLint, type check

**Target Platform**: ezRepo API

**Project Type**: Web application, only `apps/api` changes

**Performance Goals**: N/A

**Constraints**: Same validation messages as for other fields

**Scale/Scope**: 9 DTO files, 1 test file

## Constitution Check

| Principle                      | Before research | After design                                                                   |
| ------------------------------ | --------------- | ------------------------------------------------------------------------------ |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                                             |
| II. Authorization in the Query | Pass            | Pass. Not affected                                                             |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                             |
| IV. Idempotent Background Work | Pass            | Pass. Not affected                                                             |
| V. Tested, Explicit Contracts  | Pass            | Pass. One test covers all affected DTOs with the production validation options |

## Changes

| File                                                          | Change                    |
| ------------------------------------------------------------- | ------------------------- |
| `src/modules/issues/dto/issue-query.dto.ts`                   | Trims only strings        |
| `src/modules/mcp/dto/mcp-access-token.dto.ts`                 | Trims only strings        |
| `src/modules/notifications/dto/notification-query.dto.ts`     | Trims only strings        |
| `src/modules/providers/dto/provider-account-query.dto.ts`     | Trims only strings        |
| `src/modules/providers/dto/repository-sync-job.dto.ts`        | Trims only strings        |
| `src/modules/pull-requests/dto/pull-request-query.dto.ts`     | Trims only strings        |
| `src/modules/repositories/dto/repository-query.dto.ts`        | Trims only strings        |
| `src/modules/security-alerts/dto/security-alert-query.dto.ts` | Trims only strings        |
| `src/modules/workflow-runs/dto/workflow-run-query.dto.ts`     | Trims only strings        |
| `src/config/string-input.spec.ts`                             | Checks every affected DTO |

Paths are relative to `apps/api`. The web application never sends such values and stays unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/008-invalid-string-input/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

There is no data model and no new contract.

**Structure Decision**: The change stays in the existing DTOs.

## Delivery

One increment. One Changeset (`patch` for `ezrepo`) follows after all tasks.

## Risks

- A client that relied on the error status 500 now gets 400.
