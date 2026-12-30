# Implementation Plan: Keep the Page While ezRepo Is Unavailable

**Branch**: `291-rate-limit-429-while-loading-a-page-sends-signed-in-users-to-the-sign-in-page` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

The authentication store tells a failed check apart from a missing session. The global route middleware then keeps the address and marks the route as unavailable, and `app.vue` shows a message instead of the page. Trying again repeats the navigation to the same address, so all access rules run again. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: Nuxt 4, Nuxt UI, Pinia. No new dependency

**Storage**: No schema change

**Testing**: Playwright with mocked API responses, one manual check with the real API, ESLint, `nuxt typecheck`, Vitest

**Target Platform**: Current browsers

**Project Type**: Web application, `apps/web` and `docs`

**Performance Goals**: N/A

**Constraints**: No new requests, no change of the API

**Scale/Scope**: 1 store, 3 middleware files, 1 new component, 8 locale files, 2 test files, 1 documentation page

## Constitution Check

| Principle                      | Before research | After design                                                                               |
| ------------------------------ | --------------- | ------------------------------------------------------------------------------------------ |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                                                         |
| II. Authorization in the Query | Pass            | Pass. Not affected                                                                         |
| III. Secrets Stay Secret       | Pass            | Pass. Not affected                                                                         |
| IV. Idempotent Background Work | Pass            | Pass. Not affected                                                                         |
| V. Tested, Explicit Contracts  | Pass            | Pass. Browser tests cover all kinds of failures, and the message is checked in the browser |

## Changes

| File                                                      | Change                                                                                                     |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `apps/web/app/store/auth.ts`                              | `unavailable` is set when a stored token could not be checked; `initialize()` checks again while it is set |
| `apps/web/app/middleware/routing.global.ts`               | Mark the route as unavailable instead of redirecting, also when the setup status cannot be read            |
| `apps/web/app/middleware/admin.ts, manager.ts`            | Do not redirect while the user is unknown                                                                  |
| `apps/web/app/app.vue, components/layout/unavailable.vue` | Show the message in the layout of the sign-in page instead of the page                                     |
| `apps/web/i18n/locales/*.json`                            | Title, description, and button                                                                             |
| `docs/troubleshooting.md`                                 | Message and request limit                                                                                  |

The API does not change.

## Project Structure

### Documentation (this feature)

```text
specs/014-temporarily-unavailable-page/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

There is no data model and no new contract.

**Structure Decision**: The message is part of the application shell, so it lives in `components/layout`.

## Delivery

One increment for the application and one for the documentation. One Changeset (`patch` for `ezrepo`) follows after all tasks.

## Risks

- A page must not be mounted before its access rules ran. The mark is part of the route, so it changes only when the navigation has finished.
- The sidebar is missing while the message is shown. This is intended, because it would send more requests.
