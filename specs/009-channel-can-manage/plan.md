# Implementation Plan: Correct canManage After Changing a Notification Channel

**Branch**: `294-creating-or-updating-a-notification-channel-returns-canmanage-false-for-administrators` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

The controller passes the permission of the caller to the DTO in every case, and the parameter loses its default value. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: NestJS. No new dependency

**Storage**: No schema change

**Testing**: Jest, ESLint, type check

**Target Platform**: ezRepo API

**Project Type**: Web application, only `apps/api` changes

**Performance Goals**: N/A

**Constraints**: The fields of the answers do not change

**Scale/Scope**: 2 source files, 2 test files

## Constitution Check

| Principle                      | Before research | After design                                                                       |
| ------------------------------ | --------------- | ---------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                                                 |
| II. Authorization in the Query | Pass            | Pass. `canManage` only describes the permission. The service still checks the role |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                                 |
| IV. Idempotent Background Work | Pass            | Pass. Not affected                                                                 |
| V. Tested, Explicit Contracts  | Pass            | Pass. A controller test compares the endpoints. The DTO type stays the same        |

## Changes

| File                                   | Change                                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| `notifications.controller.ts`          | One private helper maps a channel for the caller. `list`, `create`, and `update` use it |
| `dto/notification-channel.dto.ts`      | `canManage` becomes a required parameter of `fromModel`                                 |
| `dto/notification-channel.dto.spec.ts` | Passes the parameter                                                                    |
| `notifications.controller.spec.ts`     | New test for creating, updating, and listing                                            |

Paths are relative to `apps/api/src/modules/notifications`. The web application reads the value from the list and stays unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/009-channel-can-manage/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

There is no data model and no new contract.

**Structure Decision**: The change stays in the existing controller and DTO.

## Delivery

One increment. One Changeset (`patch` for `ezrepo`) follows after all tasks.

## Risks

- None known. Clients that ignored the value are not affected.
