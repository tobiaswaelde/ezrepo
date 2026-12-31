# Implementation Plan: Approve Updates from the Table

**Branch**: `327-approve-updates-from-the-table` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

The list of package updates returns the state of the active request. The table of updates gets checkboxes, a selection bar, and the state in the row, and it refreshes while a request is active. The approval dialog splits the selection into requests and no longer leaves the page. The shared table opens the item of a clicked row. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: NestJS, Nuxt 4, Nuxt UI, Query Kit. No new dependency

**Storage**: No schema change

**Testing**: API integration test, Vitest, Playwright with mocked API responses, ESLint, type checks

**Target Platform**: Current browsers

**Project Type**: Web application, `apps/api`, `apps/web`, and `docs`

**Performance Goals**: No additional query for each row

**Constraints**: The rules for approvals in the API do not change

**Scale/Scope**: 1 DTO field, 1 shared component, 4 tables, 1 dialog, 8 locale files

## Constitution Check

| Principle                      | Before research | After design                                                                    |
| ------------------------------ | --------------- | ------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. The runner still performs all changes                                     |
| II. Authorization in the Query | Pass            | Pass. The state belongs to rows that the query already restricts                |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                              |
| IV. Idempotent Background Work | Pass            | Pass. An update that is already in progress is still rejected                   |
| V. Tested, Explicit Contracts  | Pass            | Pass. DTO and web type change together, and browser tests cover each user story |

## Changes

| File                                                             | Change                                                                  |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `apps/api/src/modules/package-updates/**`                        | `activeRequestState` in the DTO and its query                           |
| `apps/web/app/types/api/resources.ts`                            | The same field                                                          |
| `apps/web/app/components/common/data-table/index.vue`            | `itemLink` and the click handling through `composables/app/row-link.ts` |
| Tables of repositories, work items, security alerts, and updates | Set `itemLink`                                                          |
| `apps/web/app/util/update-approval.ts`                           | Select one version per package, split a selection into requests         |
| `apps/web/app/components/modules/updates/approval-dialog.vue`    | Show and send several requests, keep failed ones                        |
| `apps/web/app/components/modules/updates/selection-bar.vue`      | Number of selected updates and actions                                  |
| `apps/web/app/components/modules/updates/request-state-link.vue` | State of an active request with a link                                  |
| `apps/web/app/components/modules/updates/table-page.vue`         | Checkboxes, selection, state, and refresh                               |
| `apps/web/i18n/locales/*.json`, `docs/guide/*.md`                | Texts and documentation                                                 |

## Project Structure

### Documentation (this feature)

```text
specs/016-approve-updates-from-the-table/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

The only contract change is the additional field `activeRequestState`, so there is no separate contract document.

**Structure Decision**: Clicks on rows belong to the shared table. The rules for a selection are framework-independent and live in `util`.

## Delivery

Each task is one commit. One Changeset (`minor` for `ezrepo`) follows after all tasks.

## Risks

- A click must never run two actions. The listener ignores controls, cells with a checkbox, and selected text, and tests cover each case.
- The refresh must not overlap with itself or with a change of the filter. The existing reload already handles this.
