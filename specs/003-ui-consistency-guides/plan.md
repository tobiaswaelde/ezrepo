# Implementation Plan: Consistent Interface, Grouped Tables, Search, and Guides

**Branch**: `266-smooth-out-the-ui-page-errors-grouped-tables-unified-search-docs-links-and-guides` (planning) | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

## Summary

All pages get one structure for messages and one table component. This removes the reported layout errors and makes grouping and infinite scroll available everywhere. ezRepo detects a database with missing migrations and says so, instead of failing on single pages. One search replaces the search field and the command palette. Settings link to a revised documentation. A guide leads through the setup of the first repository, and short guides explain each page.

Each phase can be released on its own.

## Technical Context

**Language/Version**: TypeScript on Node.js 26 with the workspace's pinned versions

**Primary Dependencies**: NestJS 12, Prisma 7, CASL, Nuxt 4, Nuxt UI 4. Upgrades: `@querry-kit/nest` 2.1.2, `@querry-kit/nuxt` 1.1.2, `@querry-kit/nuxt-ui` 4.3.1. No new dependency

**Storage**: PostgreSQL. One new table and one new column for guides. Table settings stay in the browser

**Testing**: Jest for the API, Vitest for the web application, Playwright for pages and documentation

**Target Platform**: Self-hosted with Docker Compose, current browsers on phones and computers

**Project Type**: Web application with API and SPA

**Performance Goals**: Search results within 1 second after typing stops and groups within 1 second, with 100 repositories and 10,000 issues and pull requests

**Constraints**: No provider writes, no data outside the permissions of the user, usable from a width of 360 pixels, all texts in eight languages

**Scale/Scope**: 17 tables, about 25 guides, 20 documentation links

## Constitution Check

| Principle                      | Before research | After design                                                                                                                                                                           |
| ------------------------------ | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Read-Only Provider Access   | Pass            | Pass. The guide explains the webhook, and the user creates it at the provider                                                                                                          |
| II. Authorization in the Query | Pass            | Pass. Groups, counts, names, and search use the restriction of the list. Allowed grouping fields depend on the ability                                                                 |
| III. Secrets Stay Secret       | Pass            | Pass. The setup progress contains only booleans and an id. Guides do not read form fields. Error responses no longer contain database details                                          |
| IV. Idempotent Background Work | Pass            | Pass. Saving a guide state is idempotent. Jobs pause while the schema is outdated, and durable records are processed later                                                             |
| V. Tested, Explicit Contracts  | Pass            | Pass. [Tables](./contracts/table-grouping.md), [search](./contracts/search-and-navbar.md), [links](./contracts/documentation-links.md), and [guides](./contracts/guides.md) have tests |

## Architecture

### Pages and errors

- `components/layout/page.vue` gets a slot `alerts` with fixed spacing. Pages stop setting margins on alerts.
- `composables/app/page-errors.ts` collects failures as `{ key, label, retry }`. `components/layout/page-errors.vue` shows one alert.
- `SchemaStateService` in the health module compares bundled and applied migrations. A global guard returns 503 with `DATABASE_SCHEMA_OUTDATED`. The API client of the web application recognizes the code and shows one banner in the layout. Page errors are not shown in addition.

### Tables

- `components/common/data-table/` wraps the grouped table, toolbar, and footer of Query Kit. `composables/api/table.ts` stays the typed entry point and gains grouping fields and loading mode.
- In the API, `src/grouping/` contains the field definitions, the resolver for `relationEnum`, and the names for `foreignKey`. Each query service declares its fields.
- Repository jobs and awaiting approval become Query Kit resources.

### Search

- `components/layout/command-palette.vue` is the only search window. `composables/app/command-palette.ts` combines navigation and actions with the results of `composables/app/global-search.ts`.
- `global-search.vue` becomes the button that looks like a field.

### Documentation

- `util/docs-links.ts` and `components/common/docs-link.vue` in the web application, checked by `scripts/check-docs.ts`.

### Guides

- `app/guides/` contains one definition per guide. `composables/app/guides.ts` runs one guide at a time, controls navigation, and stores the result.
- `components/modules/guides/` contains spotlight, bubble, help window, and the setup card for the settings.
- `src/modules/guides/` in the API stores states and calculates the setup progress.
- One shared function decides about access to navigation, routes, and guides.

## Delivery Phases

| Phase | Story | Delivers                                                      | Depends on                                             |
| ----- | ----- | ------------------------------------------------------------- | ------------------------------------------------------ |
| 1     | US1   | Common messages, no overflow, detection of missing migrations | None                                                   |
| 2     | US2   | Query Kit upgrade, common table, grouping, infinite scroll    | Phase 1                                                |
| 3     | US3   | One search, user menu                                         | None, uses the upgrade of Phase 2 if present           |
| 4     | US4   | Revised documentation, links from settings                    | Phases 1 to 3 for the described functions              |
| 5     | US5   | Guide engine, setup guide, page guides, help window           | Phases 1 to 4, because guides point to the final pages |

## Project Structure

### Documentation (this feature)

```text
specs/003-ui-consistency-guides/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
├── contracts/
│   ├── table-grouping.md
│   ├── search-and-navbar.md
│   ├── documentation-links.md
│   └── guides.md
└── tasks.md                 # Ordered implementation tasks
```

### Source Code (repository root)

```text
apps/api/
├── prisma/                          # UserGuideState, User.guidesAutoStart, migration
└── src/
    ├── grouping/                    # Field kinds, counts through relations, names
    ├── modules/health/              # Schema state and guard
    ├── modules/guides/              # Guide states and setup progress
    └── modules/<resource>/          # group-by route per table
apps/web/app/
├── components/common/data-table/    # The only table wrapper
├── components/common/docs-link.vue
├── components/layout/               # Page messages, search button, palette, user menu
├── components/modules/guides/       # Spotlight, bubble, help window, setup card
├── composables/{api,app}/           # Table, page errors, search, guides
├── guides/                          # Guide definitions
└── util/{docs-links,access}.ts
docs/                                # Revised structure and new pages
scripts/check-docs.ts                # Also checks links from the web application
```

**Structure Decision**: Keep the existing applications and layout rules of `AGENTS.md`. `apps/web/app/guides/` is new, because definitions are neither components nor composables.

## Validation Strategy

- Focused unit and integration tests in each task, then lint, type check, and tests of the affected projects.
- API integration tests with two users and different repositories for every `group-by` route.
- One browser test for the layout of all routes at 360, 390, 768, 1169, and 1440 pixels, with and without errors.
- Screenshots in light and dark mode for the common table, the search, and the guides.
- A test that starts the current API against a database without the latest migration, and applies it while the API runs.
- `pnpm docs:check` and `pnpm test:docs:e2e` for the documentation.
- The scenarios in [quickstart.md](./quickstart.md) before each release. The webhook delivery needs a real provider and a public address, so it is a manual check.

## Risks

| Risk                                                               | Response                                                                                                                      |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| The Query Kit major versions change existing behavior              | Separate task before all table changes, with the complete test suite                                                          |
| The cause of the loading errors on the user's installation differs | Check `docker compose logs migrate` there before Phase 1. The common messages help with any cause                             |
| A wrong schema check blocks a healthy installation                 | `unknown` never blocks. Tests cover additional, failed, and missing migrations and a missing table                            |
| Groups reveal data of other repositories                           | Same restriction as the list, tests with two users for every resource                                                         |
| Groups are slow on large tables                                    | Measure with 10,000 entries. Add an index only where the measurement needs it                                                 |
| The common table loses functions of a page                         | Move one page per task. Existing browser tests must pass without weaker expectations                                          |
| Guides break when a page changes                                   | A browser test plays every guide and fails if a target is missing                                                             |
| Automatic guides disturb users or existing tests                   | One option turns them off. The common test fixture turns them off, and only guide tests turn them on                          |
| The focus trap of dialogs conflicts with the bubble                | Prototype inside a dialog is the first guide task                                                                             |
| Conflicts with the open phases of feature 002                      | Both change the inbox, runners, settings, and navigation. Start each phase from the current base and add guides for new pages |

## Complexity Tracking

| Addition                                | Why it is needed                                 | Simpler alternative                                                                                |
| --------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Own resolver for enums behind relations | Query Kit groups only by fields of the model     | Copied columns need migrations and synchronization                                                 |
| Own guide engine                        | Guides continue inside Nuxt UI dialogs           | `driver.js` is expected to conflict with the focus trap, see [R10](./research.md#r10-guide-engine) |
| Table for guide states                  | The state must follow the user to other browsers | `localStorage` repeats all guides per browser                                                      |
