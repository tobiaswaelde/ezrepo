# Implementation Plan: Protect the Users and Provider Accounts Pages

**Branch**: `292-users-and-provider-accounts-pages-open-for-users-without-the-administrator-role` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

Both pages get the existing `admin` middleware. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: Nuxt 4. No new dependency

**Storage**: No schema change

**Testing**: Playwright with mocked API responses, ESLint, `nuxt typecheck`

**Target Platform**: Current browsers

**Project Type**: Web application, only `apps/web` changes

**Performance Goals**: N/A

**Constraints**: Same behavior as the other administration pages

**Scale/Scope**: 2 pages, 1 test file

## Constitution Check

| Principle                      | Before research | After design                                                                |
| ------------------------------ | --------------- | --------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                                          |
| II. Authorization in the Query | Pass            | Pass. The API keeps enforcing the role. The middleware is only presentation |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                          |
| IV. Idempotent Background Work | Pass            | Pass. Not affected                                                          |
| V. Tested, Explicit Contracts  | Pass            | Pass. A browser test covers all restricted pages                            |

## Changes

| File                            | Change                                              |
| ------------------------------- | --------------------------------------------------- |
| `app/pages/admin/users.vue`     | `middleware: 'admin'` in `definePageMeta`           |
| `app/pages/admin/providers.vue` | `middleware: 'admin'` in `definePageMeta`           |
| `app/util/access.ts`            | Exports the list of restricted pages for the test   |
| `tests/e2e/page-access.spec.ts` | New test for all pages restricted to administrators |

Paths are relative to `apps/web`. There are no text changes.

## Project Structure

### Documentation (this feature)

```text
specs/010-admin-page-access/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

There is no data model and no new contract.

**Structure Decision**: The change stays in the existing pages.

## Delivery

One increment. One Changeset (`patch` for `ezrepo`) follows after all tasks.

## Risks

- None known.
