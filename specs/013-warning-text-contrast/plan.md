# Implementation Plan: Readable Warning Text in Light Mode

**Branch**: `307-warning-text-has-too-little-contrast-in-light-mode` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

A separate color for the text utilities of `warning` replaces `yellow-500` with `yellow-800` in light mode. The only solid warning alert gets the common style. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: Nuxt UI 4.12, Tailwind CSS 4. No new dependency

**Storage**: No schema change

**Testing**: Playwright with mocked API responses, ESLint, `nuxt typecheck`

**Target Platform**: Current browsers

**Project Type**: Web application, only `apps/web` changes

**Performance Goals**: N/A

**Constraints**: Backgrounds, borders, and dark mode keep their colors

**Scale/Scope**: 1 style sheet, 1 Vue file, 1 test file

## Constitution Check

| Principle                      | Before research | After design                                                                     |
| ------------------------------ | --------------- | -------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                                               |
| II. Authorization in the Query | Pass            | Pass. Not affected                                                               |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                               |
| IV. Idempotent Background Work | Pass            | Pass. Not affected                                                               |
| V. Tested, Explicit Contracts  | Pass            | Pass. A browser test measures the rendered contrast, and screenshots are checked |

## Changes

| File                                                 | Change                                                                                                                     |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `app/assets/css/main.css`                            | `--text-color-warning` points to `--ui-text-warning`: `yellow-800` in light mode, the unchanged warning color in dark mode |
| `app/components/modules/repositories/add-dialog.vue` | Subtle style and icon for the notice about missing provider accounts                                                       |
| `tests/e2e/warning-contrast.spec.ts`                 | Measures all visible warning texts and icons in both modes                                                                 |

Paths are relative to `apps/web`. The documentation shows its screenshots in dark mode, so they stay unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/013-warning-text-contrast/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

There is no data model and no new contract.

**Structure Decision**: The color is defined next to the other global styles.

## Delivery

Two increments. One Changeset (`patch` for `ezrepo`) follows after all tasks.

## Risks

- `yellow-800` is a dark, brownish yellow. The yellow background, the border, and the icon keep the alert recognizable as a warning.
- A new Nuxt UI version could use other classes for the text. The test would show this.
