# Implementation Plan: Find Add Actions by the Name of Their Button

**Branch**: `300-search-does-not-find-add-repository` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

The action uses the text of its button. All add actions also carry the names of their button and dialog as invisible search terms. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: Nuxt UI 4.12, Vue I18n. No new dependency

**Storage**: No schema change

**Testing**: Playwright with mocked API responses, Vitest for the locale files, ESLint, `nuxt typecheck`

**Target Platform**: Current browsers

**Project Type**: Web application, only `apps/web` changes

**Performance Goals**: N/A

**Constraints**: No new texts

**Scale/Scope**: 2 source files, 8 locale files, 1 test file

## Constitution Check

| Principle                      | Before research | After design                                                                                  |
| ------------------------------ | --------------- | --------------------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                                                            |
| II. Authorization in the Query | Pass            | Pass. Not affected                                                                            |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                                            |
| IV. Idempotent Background Work | Pass            | Pass. Not affected                                                                            |
| V. Tested, Explicit Contracts  | Pass            | Pass. Browser tests cover all names. The locale test checks that all files have the same keys |

## Changes

| File                                        | Change                                                                                                            |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `app/composables/app/command-palette.ts`    | `createAddAction` accepts further names as `keywords`. The repository action uses `repositories.add` as its label |
| `app/components/layout/command-palette.vue` | `filterCommands` also searches the `keywords`                                                                     |
| `i18n/locales/*.json`                       | Removes the unused `commandPalette.addRepository`                                                                 |
| `tests/e2e/command-palette.spec.ts`         | Searches by every name                                                                                            |

Paths are relative to `apps/web`.

## Project Structure

### Documentation (this feature)

```text
specs/012-search-add-actions/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

There is no data model and no new contract.

**Structure Decision**: The change stays in the existing composable and component.

## Delivery

One increment. One Changeset (`patch` for `ezrepo`) follows after all tasks.

## Risks

- The visible name of the action changes from "Add repositories" to "Add repository".
