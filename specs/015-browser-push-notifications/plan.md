# Implementation Plan: Working Browser Push Notifications

**Branch**: `301-browser-push-notifications-do-not-work` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## Summary

The API reports expired subscriptions as not reached, logs status codes, and returns hashes of the subscriptions of the current user. The page compares them with the subscription of the browser, repairs it when needed, and explains why push is unavailable. See [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: `web-push`, Push API, Workbox service worker, Nuxt UI. No new dependency

**Storage**: No schema change

**Testing**: Jest, Playwright with mocked API responses, Playwright with the production build and the Chrome DevTools Protocol

**Target Platform**: Browsers with Push API

**Project Type**: Web application, `apps/api`, `apps/web`, and `docs`

**Performance Goals**: N/A

**Constraints**: No secrets in logs, stored errors, or responses; no database change

**Scale/Scope**: 2 services, 1 DTO, 1 composable, 1 new component, 8 locale files, 5 test files, 2 documentation pages

## Constitution Check

| Principle                      | Before research | After design                                                                                                             |
| ------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| I. Read-Only Provider Access   | Pass            | Pass. Not affected                                                                                                       |
| II. Authorization in the Query | Pass            | Pass. Not affected                                                                                                       |
| III. Secrets Stay Secret       | Pass            | Pass. Endpoints and keys stay encrypted. Only hashes of the own endpoints are returned, and only status codes are logged |
| IV. Idempotent Background Work | Pass            | Pass. Not affected                                                                                                       |
| V. Tested, Explicit Contracts  | Pass            | Pass. API tests, browser tests, and a test with the production build cover the behavior                                  |

## Changes

| File                                                                  | Change                                                                |
| --------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `apps/api/src/modules/notifications/browser-push.service.ts`          | Expired is not delivered, status codes, endpoint hashes in the status |
| `apps/api/src/modules/notifications/notification-delivery.service.ts` | At least one reached device, reason of the failure                    |
| `apps/web/app/composables/app/browser-push.ts`                        | State, comparison with server and key, repair, error kinds            |
| `apps/web/app/components/modules/notifications/browser-push-card.vue` | Card with the reason, taken out of the page                           |
| `apps/web/tests/pwa/notifications.spec.ts`                            | Handlers of the service worker with the production build              |
| `docs/notifications.md, docs/troubleshooting.md`                      | Setup, recipients, and failures                                       |

The database schema does not change, because the hash of each endpoint is already stored.

## Project Structure

### Documentation (this feature)

```text
specs/015-browser-push-notifications/
├── checklists/requirements.md
├── contracts/browser-push-status.md
├── plan.md
├── quickstart.md
├── research.md
├── spec.md
└── tasks.md
```

There is no data model and no new contract.

**Structure Decision**: The card moves out of the page, because it now has its own states.

## Delivery

Four increments, starting with the results of the API. One Changeset (`patch` for `ezrepo`) follows after all tasks.

## Risks

- A browser test cannot use the real push service, because the test environment has no access to it. The message is delivered through the Chrome DevTools Protocol instead.
- Deliveries that were wrongly reported as delivered now appear as failed. This is intended.
