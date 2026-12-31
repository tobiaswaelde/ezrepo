# Implementation Plan: Groups for the Events of a Notification Channel

**Branch**: `claude/compassionate-ptolemy-js6wg7` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

A typed constant assigns each event to a group. A new component shows the groups with a checkbox for all events and keeps the existing filters per event. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: Nuxt UI `UCheckbox`. No new dependency

**Storage**: No schema change

**Testing**: Vitest for the assignment, Playwright with mocked API responses

**Target Platform**: Browsers

**Project Type**: Web application, only `apps/web` and `docs` change

**Performance Goals**: N/A

**Constraints**: The request to the API stays the same; the dialog fits 360 px

**Scale/Scope**: 1 new component, 1 new constant, 1 dialog, 8 locale files, 2 test files, 1 documentation page

## Constitution Check

| Principle                      | Before research | After design                                                                     |
| ------------------------------ | --------------- | -------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                                               |
| II. Authorization in the Query | Pass            | Pass. Not affected                                                               |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                               |
| IV. Idempotent Background Work | Pass            | Pass. Not affected                                                               |
| V. Tested, Explicit Contracts  | Pass            | Pass. Unit and browser tests cover the behavior. The API contract stays the same |

## Changes

| File                                                               | Change                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `apps/web/app/util/notification-event-groups.ts`                   | New. Groups with their events, complete by type                  |
| `apps/web/app/components/modules/notifications/channel-events.vue` | New. Groups, checkboxes, and filters, taken out of the dialog    |
| `apps/web/app/components/modules/notifications/channel-dialog.vue` | Uses the component and the constant                              |
| `apps/web/i18n/locales/*.json`                                     | Six headings in eight languages                                  |
| `apps/web/tests/e2e/notifications.spec.ts`                         | Selecting, clearing, mixed state, kept filters, keyboard, 360 px |
| `docs/notifications.md`                                            | One sentence about selecting a whole group                       |

There is no data model and no new contract.

## Project Structure

### Documentation (this feature)

```text
specs/016-notification-event-groups/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

**Structure Decision**: The section moves out of the dialog, because it now has its own behavior.

## Delivery

One increment. One Changeset (`minor` for `ezrepo`) follows after all tasks.

## Risks

- Selecting a large group opens the filters of all of its events, which makes the dialog longer. The dialog scrolls, as it does today with many events.
