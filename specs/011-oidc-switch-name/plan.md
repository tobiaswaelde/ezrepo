# Implementation Plan: Accessible Name for the OIDC Switch

**Branch**: `293-oidc-switch-in-the-authentication-settings-has-no-accessible-name` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

The row becomes a horizontal `UFormField`, which connects the label and the description to the switch. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: Nuxt UI 4.12. No new dependency

**Storage**: No schema change

**Testing**: Playwright with mocked API responses, ESLint, `nuxt typecheck`

**Target Platform**: Current browsers

**Project Type**: Web application, only `apps/web` changes

**Performance Goals**: N/A

**Constraints**: No text changes, same layout

**Scale/Scope**: 1 Vue file, 1 test file

## Constitution Check

| Principle                      | Before research | After design                                                                                |
| ------------------------------ | --------------- | ------------------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                                                          |
| II. Authorization in the Query | Pass            | Pass. Not affected                                                                          |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                                          |
| IV. Idempotent Background Work | Pass            | Pass. Not affected                                                                          |
| V. Tested, Explicit Contracts  | Pass            | Pass. A browser test reads the accessible name and description, and screenshots are checked |

## Changes

| File                                            | Change                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `app/components/modules/settings/oidc-card.vue` | `UFormField` with `orientation="horizontal"`, `label`, and `description` around the switch |
| `tests/e2e/oidc.spec.ts`                        | Checks the name, the description, and the label                                            |

Paths are relative to `apps/web`. The target `oidc-enable` of the guide stays on the row.

## Project Structure

### Documentation (this feature)

```text
specs/011-oidc-switch-name/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

There is no data model and no new contract.

**Structure Decision**: The change stays in the existing component.

## Delivery

One increment. One Changeset (`patch` for `ezrepo`) follows after all tasks.

## Risks

- The label uses the font size of the form fields and is slightly smaller than before.
