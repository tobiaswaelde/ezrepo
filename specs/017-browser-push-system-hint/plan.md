# Implementation Plan: Hint That the Operating System Can Block Browser Push

**Branch**: `claude/compassionate-ptolemy-js6wg7` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

The final error of a delivery names expired subscriptions. The web application translates it together with the hint, and the card and the documentation mention the setting. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: Existing notification delivery and Nuxt UI. No new dependency

**Storage**: No schema change. New deliveries store a more specific final error

**Testing**: Jest, Vitest, Playwright with mocked API responses

**Target Platform**: ezRepo API and browsers

**Project Type**: Web application, `apps/api`, `apps/web`, and `docs`

**Performance Goals**: N/A

**Constraints**: The hint never claims a cause; no secrets in stored errors

**Scale/Scope**: 1 service, 1 helper, 1 page, 1 card, 8 locale files, 4 test files, 2 documentation pages

## Constitution Check

| Principle                      | Before research | After design                                                  |
| ------------------------------ | --------------- | ------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                            |
| II. Authorization in the Query | Pass            | Pass. Not affected                                            |
| III. Secrets Stay Secret       | Pass            | Pass. The final error is a fixed text without endpoint or key |
| IV. Idempotent Background Work | Pass            | Pass. Retries and recorded attempts stay the same             |
| V. Tested, Explicit Contracts  | Pass            | Pass. API, unit, and browser tests cover the message          |

## Changes

| File                                                                  | Change                                                             |
| --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `apps/api/src/modules/notifications/notification-delivery.service.ts` | Browser push returns the reason instead of only success or failure |
| `apps/web/app/util/notification-error.ts`                             | New kind `subscriptionsExpired`                                    |
| `apps/web/app/pages/notifications/index.vue`                          | The failed test of browser push shows a known reason               |
| `apps/web/app/components/modules/notifications/browser-push-card.vue` | Hint below the description                                         |
| `apps/web/i18n/locales/*.json`                                        | Two texts in eight languages                                       |
| `docs/notifications.md`, `docs/troubleshooting.md`                    | Setup step and solution for macOS and Windows                      |

There is no data model and no new contract. The type of the final error stays a text.

## Project Structure

### Documentation (this feature)

```text
specs/017-browser-push-system-hint/
├── checklists/requirements.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

**Structure Decision**: The change stays in the existing files.

## Delivery

One increment. One Changeset (`patch` for `ezrepo`) follows after all tasks.

## Risks

- The final error of an event that was retried stays general, because the retry finds no subscription anymore. Its first attempt still shows the hint.
- The case of the issue needs a real Mac and the push service of Google, so it cannot be reproduced here.
