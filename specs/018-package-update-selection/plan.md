# Implementation Plan: Approve Package Updates from the Table and Open Rows with a Click

**Branch**: `claude/compassionate-ptolemy-js6wg7` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

The table gets a selection that a pure function divides into the requests of the existing API. The list of updates returns the state of the active request and refreshes while one is active. The shared table opens the marked link of a row with a click. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: Query Kit tables, Nuxt UI, VueUse. No new dependency

**Storage**: No schema change

**Testing**: Jest with PostgreSQL, Vitest, Playwright with mocked API responses

**Target Platform**: ezRepo API and browsers

**Project Type**: Web application, `apps/api`, `apps/web`, and `docs`

**Performance Goals**: At most one refresh of the table and the recent approvals every 15 seconds, only while a request is active and the page is visible

**Constraints**: The rules for approvals stay in the API; the table keeps its view during a refresh

**Scale/Scope**: 1 DTO, 1 controller, 1 helper, 2 composables, 2 new components, 4 other tables, 8 locale files, 5 test files, 3 documentation pages

## Constitution Check

| Principle                      | Before research | After design                                                                                                        |
| ------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. The approvals create only ezRepo records. No provider call changes                                            |
| II. Authorization in the Query | Pass            | Pass. Each request is still checked by the API. The new field belongs to a request that the caller can already read |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                                                                  |
| IV. Idempotent Background Work | Pass            | Pass. The API still rejects a second active request for the same update, so trying again is safe                    |
| V. Tested, Explicit Contracts  | Pass            | Pass. The DTO, the web type, and the tests change together. Browser tests and screenshots cover the interface       |

## Changes

| File                                                                                              | Change                                               |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `apps/api/src/modules/package-updates/package-updates.controller.ts`, `dto/package-update.dto.ts` | Field `activeRequestState`                           |
| `apps/web/app/types/api/resources.ts`                                                             | The same field                                       |
| `apps/web/app/util/update-approval-plan.ts`                                                       | New. Divides a selection into requests               |
| `apps/web/app/composables/app/update-selection.ts`                                                | New. Selection across pages                          |
| `apps/web/app/composables/app/row-link.ts`                                                        | New. Clicks on rows                                  |
| `apps/web/app/components/common/data-table/index.vue`                                             | Uses the clicks on rows                              |
| `apps/web/app/components/modules/updates/selection-bar.vue`                                       | New. Number, action, and clearing                    |
| `apps/web/app/components/modules/updates/approval-plan-dialog.vue`                                | New. Planned pull requests, approval, and errors     |
| `apps/web/app/components/modules/updates/approval-dialog.vue`                                     | Only for all patch and minor updates of a repository |
| `apps/web/app/components/modules/updates/table-page.vue`                                          | Selection, state, refresh, and staying in the table  |
| Tables of issues, pull requests, security alerts, and repositories                                | Marked link                                          |
| `docs/guide/package-updates.md`, `docs/guide/tables-search.md`                                    | Selection, state, and clicks on rows                 |

The API contract is in [contracts/package-update-state.md](./contracts/package-update-state.md). There is no data model, because nothing new is stored.

## Project Structure

### Documentation (this feature)

```text
specs/018-package-update-selection/
├── checklists/requirements.md
├── contracts/package-update-state.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

**Structure Decision**: The division and the clicks on rows are separate from the components, so they can be tested alone.

## Delivery

Three increments that can be released on their own, in the order of the dependencies: state in the table, selection and approval, clicks on rows. One Changeset (`minor` for `ezrepo`) follows after all tasks.

## Risks

- The change of the shared table affects all tables. The complete browser suite runs before the pull request is ready.
- A browser can block a new tab. The new tabs open directly in the click, which browsers allow.
- Tests cannot run the real runner here. The states come from mocked responses and the API tests.
