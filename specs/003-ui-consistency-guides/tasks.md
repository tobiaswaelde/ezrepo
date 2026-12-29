# Tasks: Consistent Interface, Grouped Tables, Search, and Guides

**Input**: Design documents from `/specs/003-ui-consistency-guides/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [table contract](./contracts/table-grouping.md), [search contract](./contracts/search-and-navbar.md), [link contract](./contracts/documentation-links.md), [guide contract](./contracts/guides.md)

**Tests**: The constitution requires focused tests for every behavior change. Each task contains its own code, tests, and documentation instead of separate test tasks.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other [P] tasks of the same phase after its listed dependencies are done.
- **[Story]**: User story from the specification.
- Each task is one commit. It is done when its acceptance line and the relevant lint, type, and test checks pass.
- User-visible text goes into every file in `apps/web/i18n/locales/`.
- API changes include the Bruno collection in `apps/api/bruno/` and the web contracts in `apps/web/app/types/api/`.
- Field rules are defined in [data-model.md](./data-model.md). Tasks name the fields that they implement.
- Visual changes are checked in a browser in light and dark mode at 390 and 1440 pixels.

## Phase 1: Setup

- [x] T001 Add the common page structure, the table wrapper, the single search, the check for missing migrations, and the guides to `PLAN.md`.
  - Depends on: None. Requirements: FR-002, FR-005, FR-008, FR-013, FR-019.
  - Acceptance: `PLAN.md` does not contradict this plan and still describes read-only provider access.

## Phase 2: Foundational

No common blocking tasks. The foundations of a story are its first tasks.

## Phase 3: User Story 1 - See consistent pages and understandable errors (Priority: P1) 🎯 MVP

**Goal**: No page overflows, and each problem is shown once with its cause.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 1.

- [x] T002 [US1] Add the slot for page messages in `apps/web/app/components/layout/page.vue`, the common alert in `apps/web/app/components/layout/page-errors.vue`, and the failure list in `apps/web/app/composables/app/page-errors.ts`.
  - Depends on: T001. Requirements: FR-001, FR-002, FR-003.
  - Acceptance: Tests cover one, several, and repeated failures, a retry that solves only some of them, and a notice together with an error. The alert has no overflow at 360 pixels with a long text.
- [x] T003 [US1] Use the common messages in `apps/web/app/components/modules/{work-items,updates,workflow-runs,security-alerts}/table-page.vue`, `apps/web/app/components/modules/updates/request-list.vue`, and the pages in `apps/web/app/pages/{repositories,notifications,admin}/`. Separate failed filter options and summaries from a failed list, and hide the text for an empty list while the list has an error.
  - Depends on: T002. Requirements: FR-001, FR-002, FR-003, FR-004.
  - Acceptance: Browser tests reproduce the screenshots 1, 2, and 4 to 8. Updates shows one message if both requests fail. Issues stays usable if only the filter fails.
- [x] T004 [US1] Use the common messages in the remaining pages in `apps/web/app/pages/`, including awaiting approval, jobs, inbox, dashboard, details, and settings, and extend `apps/web/tests/e2e/page-layout.spec.ts` to all routes.
  - Depends on: T003. Requirements: FR-001, FR-002, FR-003, FR-004.
  - Acceptance: The test visits every route at 360, 390, 768, 1169, 1440, and 1920 pixels, with successful and failed requests, and finds 0 pixels of overflow and at most one error. The notice on awaiting approval has equal space above and below. A new route without an entry in the test fails.
- [x] T005 [P] [US1] Detect missing migrations in `apps/api/src/modules/health/schema-state.service.ts`, report them in `/api/health`, and refuse dependent requests and background jobs with a global guard. Follow `data-model.md` for `SchemaState.ok`, `SchemaState.outdated`, and `SchemaState.unknown`.
  - Depends on: T001. Requirements: FR-005.
  - Acceptance: Integration tests with PostgreSQL cover a missing, an unfinished, a rolled back, and an additional migration, a missing migration table, and recovery without a restart. Health, version, and the public session routes stay reachable. The response is 503 with `DATABASE_SCHEMA_OUTDATED`. Webhook deliveries receive an error that the provider can repeat. The Docker image contains the migrations.
- [x] T006 [P] [US1] Replace database details in converted Query Kit errors in `apps/api/src/prisma/prisma-exception.filter.ts` and `apps/api/src/filters/http-exception.filter.ts`.
  - Depends on: T001. Requirements: FR-007.
  - Acceptance: Tests with a missing column and an invalid filter return no table or column name. The details are in the log, without secrets. Validation messages for wrong fields stay helpful.
- [x] T007 [US1] Show the missing database update as one banner in `apps/web/app/layouts/` and in `apps/web/app/components/layout/api-status-bar.vue`, and recognize the code in `apps/web/app/composables/api/api.ts`.
  - Depends on: T002, T005. Requirements: FR-005, FR-006.
  - Acceptance: Browser tests show one banner on every page and on the sign-in page, no additional page errors, the link only for administrators, and normal pages after a retry.
- [x] T008 [US1] Add the section "Database update missing" to `docs/deployment.md` with symptoms, `docker compose logs migrate`, and the solution.
  - Depends on: T007. Requirements: FR-006, FR-018.
  - Acceptance: The section covers a failed migration and an API that was updated without the `migrate` service. `pnpm docs:check` passes.

**Checkpoint**: US1 is releasable. Run Scenario 1.

## Phase 4: User Story 2 - Group tables and scroll through all entries (Priority: P2)

**Goal**: Every table offers grouping, and every paged table also infinite scroll.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 2.

- [x] T009 [US2] Upgrade `@querry-kit/nest`, `@querry-kit/nuxt`, and `@querry-kit/nuxt-ui` to the versions in `research.md` R4 in `apps/api/package.json`, `apps/web/package.json`, and `pnpm-lock.yaml`, without new functions.
  - Depends on: T001. Requirements: FR-012.
  - Acceptance: All tests, type checks, and builds pass without weaker expectations. Saved table settings stay valid. `?` opens only the shortcut window.
- [x] T010 [US2] Add the grouping foundation in `apps/api/src/grouping/` with the kinds `scalar`, `foreignKey`, and `relationEnum`, set the query parser in `apps/api/src/main.ts`, and add `group-by` to `repositories` as the first resource.
  - Depends on: T009. Requirements: FR-008, FR-009.
  - Acceptance: Tests fix the response of the contract and cover all three kinds, names, empty values, filters, search, paging, unknown fields, and fields without permission. Two users with different repositories see different groups. The counts add up to the list total. Existing requests work with the new query parser.
- [x] T011 [US2] Add the common table in `apps/web/app/components/common/data-table/` with toolbar, footer, group names, loading mode, empty text, and errors, extend `apps/web/app/composables/api/table.ts`, and use it in `apps/web/app/pages/repositories/index.vue`.
  - Depends on: T004, T010. Requirements: FR-008, FR-010, FR-011, FR-012.
  - Acceptance: Browser tests cover two levels, translated enum values, infinite scroll in and outside of groups, a failed request for more rows, "Load more" with the keyboard, saved settings, row actions, and filter options. Existing tests for repositories pass.
- [x] T012 [P] [US2] Add `group-by` with the fields of the contract to `apps/api/src/modules/{issues,pull-requests,workflow-runs}/`, including `needs-attention`.
  - Depends on: T010. Requirements: FR-008, FR-009.
  - Acceptance: Tests for every field check the total and two users. The definition of the latest run per workflow also applies to groups of `needs-attention`.
- [x] T013 [P] [US2] Add `group-by` to `apps/api/src/modules/package-updates/` and `apps/api/src/modules/security-alerts/`.
  - Depends on: T010. Requirements: FR-008, FR-009.
  - Acceptance: Users without access to alerts get 400 for `fixesSecurityAlert` and no groups of alerts. The kind of a page limits its groups. Security updates stay first in the default order.
- [x] T014 [P] [US2] Add `group-by` to `apps/api/src/modules/notifications/`, `apps/api/src/modules/auth/users.controller.ts`, and `apps/api/src/modules/providers/provider-accounts.controller.ts`.
  - Depends on: T010. Requirements: FR-008, FR-009.
  - Acceptance: Tests for every field check the total and the access rules of the lists. No response contains addresses or credentials of a channel or account.
- [x] T015 [P] [US2] Use the common table for issues and pull requests in `apps/web/app/components/modules/work-items/table-page.vue`.
  - Depends on: T011, T012. Requirements: FR-008, FR-010, FR-011, FR-012.
  - Acceptance: Summary cards, filters in the address, labels, and links to details work with and without grouping. Browser tests group by status, repository, author, and provider.
- [x] T016 [P] [US2] Use the common table for workflow runs and runs that need attention in `apps/web/app/components/modules/workflow-runs/table-page.vue`.
  - Depends on: T011, T012. Requirements: FR-008, FR-010, FR-011, FR-012.
  - Acceptance: Live updates change loaded rows and counts without a duplicate and without moving the view. Browser tests group by status, workflow, and repository.
- [x] T017 [P] [US2] Use the common table for package updates and security alerts in `apps/web/app/components/modules/updates/table-page.vue` and `apps/web/app/components/modules/security-alerts/table-page.vue`.
  - Depends on: T011, T013. Requirements: FR-008, FR-010, FR-011, FR-012.
  - Acceptance: The selection for an approval stays correct over groups and loaded batches and keeps its limits. Viewers without access to alerts are not offered the security field.
- [x] T018 [P] [US2] Use the common table for channels, delivery history, users, and provider accounts in `apps/web/app/pages/notifications/` and `apps/web/app/pages/admin/`.
  - Depends on: T011, T014. Requirements: FR-008, FR-010, FR-011, FR-012.
  - Acceptance: Dialogs, tests of a channel, and row actions update the right group. Existing browser tests pass.
- [x] T019 [US2] Add the resource `workflow-runs/awaiting-approval` with list and `group-by` in `apps/api/src/modules/workflow-runs/`, and use the common table in `apps/web/app/pages/workflows/awaiting-approval.vue`.
  - Depends on: T011, T012. Requirements: FR-008, FR-009, FR-010, FR-012.
  - Acceptance: The page shows the same entries as before for two users. Search, sorting, and paging run in the API. The dashboard is unchanged.
- [x] T020 [US2] Change repository jobs to a Query Kit resource with `group-by` in `apps/api/src/modules/providers/repository-sync-jobs.service.ts`, and use the common table in `apps/web/app/pages/jobs.vue`.
  - Depends on: T011. Requirements: FR-008, FR-009, FR-010, FR-012.
  - Acceptance: Repositories without a job have their own group. The refresh every 5 seconds keeps scroll position, open groups, and loaded rows. Existing access rules and actions stay.
- [x] T021 [P] [US2] Add the adapter for loaded rows in `apps/web/app/composables/api/local-table.ts`, and use it in `apps/web/app/components/modules/repositories/details/{members-card,workflow-filters-card}.vue` and `apps/web/app/components/modules/repositories/repository-selection-table.vue`.
  - Depends on: T011. Requirements: FR-008, FR-012.
  - Acceptance: Tests cover groups, search, sorting, and the selection inside the dialog. These tables do not offer infinite scroll.
- [x] T022 [US2] Measure lists and groups with 100 repositories and 10,000 entries in `apps/api/src/scripts/`, and add indexes in `apps/api/prisma/` only where a measurement needs them.
  - Depends on: T015, T016, T017, T018, T019, T020. Requirements: FR-008, FR-010.
  - Acceptance: Every group request and every batch takes less than 1 second. A browser test loads 1,000 rows without a duplicate or gap. The measured values are in the pull request.

**Checkpoint**: US2 is releasable. Run Scenario 2.

## Phase 5: User Story 3 - Find everything in one place (Priority: P3)

**Goal**: One search for navigation, actions, repositories, issues, and pull requests.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 3.

- [x] T023 [US3] Merge the search into `apps/web/app/components/layout/command-palette.vue`, change `apps/web/app/components/layout/global-search.vue` to the button in the look of a search field, remove the palette button from `apps/web/app/components/layout/navbar-controls.vue`, and add issues and pull requests to `apps/web/app/composables/app/global-search.ts`.
  - Depends on: T001. Requirements: FR-013, FR-014, FR-015.
  - Acceptance: Tests cover the order and limits of the contract, `#264` and `264`, aborted requests, one failed group with a retry, access of two users, and the shortcuts Ctrl+K, Cmd+K, `/`, and `?`. The tests in `global-search.spec.ts` and `command-palette.spec.ts` are merged without losing a case. On 390 pixels, the button is an icon.
- [x] T024 [US3] Add the actions of the search contract in `apps/web/app/composables/app/command-palette.ts`, and open dialogs through a query parameter in the pages for repositories, provider accounts, and notification channels.
  - Depends on: T023. Requirements: FR-014, FR-015.
  - Acceptance: Tests run every action, check its access rule, and open each dialog by address. The parameter disappears when the dialog closes. Actions for guides follow in T033 and T034.
- [x] T025 [P] [US3] Show only profile picture and full name in the button of `apps/web/app/components/layout/user-menu.vue`.
  - Depends on: T001. Requirements: FR-016.
  - Acceptance: Tests cover a full name, only a first name, no name, a long name, no picture, and the collapsed sidebar.

**Checkpoint**: US3 is releasable. Run Scenario 3.

## Phase 6: User Story 4 - Get help from the matching documentation page (Priority: P4)

**Goal**: A complete documentation that each setting links to.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 4.

- [x] T026 [US4] Revise the documentation in `docs/` and `docs/.vitepress/config.mts` with the structure of the link contract. Compare every page with the current interface, add `docs/guide/settings.md` and `docs/guide/tables-search.md`, describe the first repository with a webhook in `docs/getting-started/index.md`, and replace outdated screenshots.
  - Depends on: T008, T022, T024, T025. Requirements: FR-018.
  - Acceptance: Every entry in the navigation and every settings area has a section. Existing addresses stay valid. `pnpm docs:check` and `pnpm test:docs:e2e` pass. Screenshots contain only invented data.
- [x] T027 [US4] Add the typed links in `apps/web/app/util/docs-links.ts` and check pages and sections in `scripts/check-docs.ts`.
  - Depends on: T026. Requirements: FR-017, FR-018.
  - Acceptance: The table of the contract matches the settings pages. The check fails for a missing page, a missing section, and an address outside of the map, and runs in CI.
- [x] T028 [US4] Add `apps/web/app/components/common/docs-link.vue` and use it in every settings area of the contract in `apps/web/app/components/modules/`, `apps/web/app/pages/admin/`, and `apps/web/app/pages/repositories/[id].vue`.
  - Depends on: T027. Requirements: FR-006, FR-017.
  - Acceptance: A browser test visits each area and compares the address with the map. The link has a name for screen readers, opens a new tab, and does not submit a form. The banner of T007 uses the map.

**Checkpoint**: US4 is releasable. Run Scenario 4.

## Phase 7: User Story 5 - Be guided through setup and new pages (Priority: P5)

**Goal**: Guides for the setup and for each page, available again at any time.

**Independent Test**: [Quickstart](./quickstart.md), Scenario 5.

- [x] T029 [US5] Build spotlight and bubble in `apps/web/app/components/modules/guides/{spotlight,step-popover}.vue`, and prove them on a page and inside the dialog for adding a repository.
  - Depends on: T001. Requirements: FR-022, FR-026.
  - Acceptance: Browser tests cover a usable target inside a dialog, Tab, Escape, the returned focus, a target outside the view, a missing target with both fallbacks, reduced motion, and the sheet at 360 pixels. Screenshots in light and dark mode are reviewed. If the dialog case fails, `research.md` R10 is updated before T032.
- [x] T030 [P] [US5] Store guide states and the automatic start in `apps/api/src/modules/guides/`, `apps/api/prisma/user-guide-state.prisma`, `apps/api/prisma/user-guide-status.prisma`, and `apps/api/prisma/user.prisma` with a migration. Follow `data-model.md` for `User.guidesAutoStart`, `UserGuideState.userId`, `UserGuideState.guideKey`, `UserGuideState.version`, and `UserGuideState.status`.
  - Depends on: T001. Requirements: FR-021, FR-022, FR-025.
  - Acceptance: Tests cover all status transitions, repeated and parallel requests, a lower version, unknown keys, keys of another role, states of another user, refused access tokens, and the deletion with the user.
- [x] T031 [P] [US5] Calculate the setup progress in `apps/api/src/modules/guides/setup-progress.service.ts`. Follow `data-model.md` for `SetupProgress.providerAccount`, `SetupProgress.repository`, `SetupProgress.webhookConfigured`, `SetupProgress.webhookReceived`, and `SetupProgress.targetRepositoryId`.
  - Depends on: T001. Requirements: FR-019, FR-025.
  - Acceptance: Tests cover each step, several repositories, a disabled account and repository, and an existing installation. Other roles get 403. The response contains no secret.
- [x] T032 [US5] Run guides in `apps/web/app/composables/app/guides.ts`, and move the access rules of navigation, middleware, and guides to `apps/web/app/util/access.ts`.
  - Depends on: T029, T030. Requirements: FR-021, FR-022, FR-025.
  - Acceptance: Tests cover the first and second visit, only one guide at a time, an open dialog, an unsaved form, leaving the page, a failed request for states, and the turned-off automatic start. Navigation and middleware behave as before. The common browser test fixture turns automatic guides off.
- [x] T033 [US5] Add the help window in `apps/web/app/components/modules/guides/help-dialog.vue`, open it from `apps/web/app/components/layout/user-menu.vue` and the search, and define the guide for the dashboard in `apps/web/app/guides/`.
  - Depends on: T024, T027, T032. Requirements: FR-020, FR-022, FR-023, FR-025.
  - Acceptance: Tests for each role compare the listed guides with the pages that the role can open. Selecting a skipped guide opens its page and plays it. A guide without a needed entry says why it is unavailable. "Show all guides again" works.
- [x] T034 [US5] Define the setup guide in `apps/web/app/guides/setup.ts`, mark its targets in `apps/web/app/components/modules/{providers,repositories}/`, and add its card to `apps/web/app/pages/admin/settings/system.vue`.
  - Depends on: T031, T033. Requirements: FR-019, FR-022, FR-024, FR-027.
  - Acceptance: A browser test runs all steps with a simulated provider and delivery. Further tests skip and continue at each step, continue without a webhook, wait longer than 60 seconds, and check that no provider write and no automatic submit happens. The card shows the progress and is visible only to administrators.
- [x] T035 [P] [US5] Define the page guides for the inbox, workflows, repositories, jobs, issues, pull requests, and package updates in `apps/web/app/guides/`, and mark the targets on their pages.
  - Depends on: T022, T033. Requirements: FR-020, FR-025.
  - Acceptance: Each guide has at most 5 steps and points to existing elements for a viewer and a manager, with entries and with an empty page. Steps for actions without permission are left out.
- [x] T036 [P] [US5] Define the page guides for security alerts, notifications, provider accounts, users, and all settings in `apps/web/app/guides/`, and mark the targets on their pages.
  - Depends on: T028, T033. Requirements: FR-020, FR-025.
  - Acceptance: As T035. Each settings guide links to its documentation.
- [x] T037 [US5] Add a browser test that plays every guide in `apps/web/tests/e2e/guides.spec.ts`, and describe help and guides in `docs/guide/help.md`.
  - Depends on: T034, T035, T036. Requirements: FR-018, FR-020, FR-026.
  - Acceptance: The test fails for a missing target, a missing text, a navigation entry without a guide, and a bubble that covers its target, at 360 and 1440 pixels. `pnpm docs:check` passes.

**Checkpoint**: US5 is releasable. Run Scenario 5, including one real webhook delivery.

## Phase 8: Polish & Cross-Cutting Concerns

- [x] T038 Run all scenarios of `specs/003-ui-consistency-guides/quickstart.md`, measure the success criteria, and record results and open points in the GitHub issue.
  - Depends on: T037. Requirements: FR-001 to FR-027.
  - Acceptance: SC-001 to SC-009 have a result. Parts that were not tested with a real provider are named.
- [x] T039 Create one Changeset for the feature in `.changeset/` with the project's Changesets CLI.
  - Depends on: T038.
  - Acceptance: The Changeset describes the result for users and names the required database migration.
  - Result: Replaced by one Changeset per released story, see the dependencies below. The Changeset of US5 names the migration.

## Dependencies & Execution Order

- US1 comes first. It fixes the reported defects.
- T009 and T010 block all other table tasks. T011 blocks all pages with tables.
- US3 needs only T001 and can run beside US2.
- US4 describes the functions of US1 to US3. T027 and T028 can start for existing sections before T026 is complete.
- US5 needs the final pages. T029, T030, and T031 can start at any time.
- If a story is released on its own, T039 is replaced by one Changeset per released story.

## Parallel Example

```text
After T001:         T002 | T005 | T006 | T009 | T023 | T025 | T029 | T030 | T031
After T010:         T011 | T012 | T013 | T014
After T011 to T014: T015 | T016 | T017 | T018 | T021
After T033:         T034 | T035 | T036
```

Tasks that change the locale files conflict easily. Merge them one after another.

## Implementation Strategy

1. **MVP**: T001 to T008. Release it as a fix for the reported defects.
2. **Tables**: T009 to T011 with repositories as the example, review the look, then the remaining tables.
3. **Search and documentation**: T023 to T028.
4. **Guides**: Prototype T029 first and review it, then the setup guide, then the page guides.
5. Stop at each checkpoint and run the scenario of the story.
