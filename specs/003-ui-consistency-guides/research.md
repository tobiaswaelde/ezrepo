# Research: Consistent Interface, Grouped Tables, Search, and Guides

## R1: Cause of the loading errors

**Finding**: Version 1.1.0 was started against a database that had only the migrations of version 1.0.1. The endpoints for repositories, pull requests, package updates, update requests, repository jobs, notification channels, and notification deliveries failed, for example because `repositories.updatesEnabled`, `pull_requests.headSha`, `notification_channels.deliveryMode`, and `notification_deliveries.dueAt` did not exist. Workflow runs, awaiting approval, issues, provider accounts, users, and settings worked. This matches the screenshots, including the failed repository filter on pages whose list loads. With all migrations applied, all these endpoints returned 200 on an empty database.

**Conclusion**: Missing migrations are the most likely cause. This was not checked on the affected installation. `docker compose logs migrate` shows it there.

**Further findings**:

- `/api/health` and the status bar report normal operation in this state.
- `@querry-kit/nest` converts the database error to a 400 response before `PrismaExceptionFilter` sees it. The response contains the column name.
- `docs/deployment.md` mentions the migration log, but not the symptom.

## R2: Detect a missing database update

**Decision**: On startup, the API compares the migration directories in its image with the finished rows in `_prisma_migrations`. If a bundled migration is missing or failed, the state is `outdated`. A global guard then answers with 503 and the code `DATABASE_SCHEMA_OUTDATED`. Health, version, and the public session endpoints stay reachable. Background jobs do not start work. The state is checked again at most every 15 seconds while it is `outdated`, so that no restart is needed. If the table does not exist, for example after `prisma db push` in development, the state is `unknown` and nothing is blocked.

**Rationale**: One clear cause replaces many partial errors, and background jobs do not write to an incomplete schema. The image already contains the migrations, because the `migrate` service uses the same image.

**Alternatives**: Only mapping the Prisma codes P2021 and P2022 keeps half-working pages and jobs. Exiting on startup hides the reason from users. Running migrations from the API conflicts with several API instances.

In addition, an exception filter maps the converted Query Kit errors with database details to a neutral message, because of FR-007.

## R3: Alerts and overflow

**Finding**: `UAlert` has a width of 100%. The pages add a horizontal margin, so the alert is wider than its container. `components/layout/page.vue` scrolls vertically without padding, and the browser therefore also allows horizontal scrolling. `/updates` shows `tableError || overviewError` and a second alert in `updates/request-list.vue`. The notice in `workflows/awaiting-approval.vue` has no bottom margin. `work-items/table-page.vue` treats failed filter options as a failed list.

**Decision**: `LayoutPage` gets a slot for messages with padding instead of margins on the children. A composable `usePageErrors` collects named failures with their retry functions, and `LayoutPageErrors` shows them as one alert. Pages no longer place their own error alerts. Hiding the overflow with `overflow-x: hidden` is rejected, because it cuts off content.

**Check**: A browser test visits every route at five widths, with and without failed requests, and compares `scrollWidth` with `clientWidth`.

## R4: Query Kit versions

**Finding**: The installed versions contain neither grouping nor infinite scroll. The new versions do.

| Package               | Installed | Needed |
| --------------------- | --------- | ------ |
| `@querry-kit/nuxt`    | 0.2.10    | 1.1.2  |
| `@querry-kit/nuxt-ui` | 3.3.10    | 4.3.1  |
| `@querry-kit/nest`    | 1.1.2     | 2.1.2  |

**Decision**: Upgrade all three together before any table changes. The major versions drop Node.js versions before 26.13, which the root `package.json` already requires. The peer ranges fit the workspace. This is checked only on paper, so the upgrade is its own task with the full test suite.

**Shortcut conflict**: The toolbar of the new version uses Shift+/ for its search. On many keyboards this is `?`, which opens the shortcut window of ezRepo. The toolbar can only turn off all its shortcuts together, so ezRepo passes `shortcuts=false`.

## R5: Grouping by enum values and relations

**Finding**: `useGroupedTable` requests `GET /<resource>/group-by` and filters rows with `{ [field]: { equals: value } }`. `QueryService.groupBy` supports only scalar fields of the model. Relations and date intervals are outside its scope.

**Decision**: Each resource has a list of public grouping fields with one of three kinds, see the [contract](./contracts/table-grouping.md):

- `scalar`: Enum, boolean, or text of the model. Uses `QueryService.groupBy` directly.
- `foreignKey`: The id of a relation with one value, such as `repositoryId`. Uses `QueryService.groupBy`. The API adds readable names with one query for the ids of the response.
- `relationEnum`: An enum or boolean behind a relation, such as the provider type of a repository. The API counts once per enum value in one transaction. There are at most ten values, so this needs no paging.

The row filter for `relationEnum` is translated by the API to a filter on the relation. The web application passes the names through an adapter around the API client before Query Kit reads the response.

**Authorization**: All counts use the same ability restriction as the list. The allowed fields depend on the ability. `fixesSecurityAlert` stays hidden from users who cannot read security alerts.

**Alternatives**: Copying provider type or repository name into each table needs migrations and synchronization. Grouping loaded rows in the browser gives wrong counts. Raw SQL bypasses the ability restriction.

**Relations with several values** (labels, assignees, event subscriptions): Not supported. An entry would be in several groups, so counts, selection, and paging would no longer add up.

## R6: Tables without Query Kit

- **Repository jobs** (`pages/jobs.vue`) has its own paging and refreshes every 5 seconds. `RepositorySyncJobsService` queries repositories with their request. It becomes a Query Kit resource. Refreshing updates the loaded rows and does not reset the scroll position.
- **Awaiting approval** (`pages/workflows/awaiting-approval.vue`) loads all rows and searches in the browser. It becomes `workflow-runs/awaiting-approval`, like the existing `workflow-runs/needs-attention`. The dashboard endpoint stays for the dashboard.
- **Members, workflow filters, and repository selection** load all rows. `QTableGrouped` accepts a compatible table contract, so a small local adapter groups the loaded rows. Counts are correct because all rows are present.

## R7: Infinite scroll with changing data

**Decision**: Use the loading mode of Query Kit with offsets. ezRepo adds the id as last sort field for a stable order. Rows are unique by id. After live updates, the loaded range is requested again.

**Rationale**: Cursor paging is not supported by Query Kit. The remaining effect, a row that moves between two requests and is seen only after a refresh, is acceptable for these lists.

## R8: One search

**Decision**: Keep the window of the command palette, because it already handles the keyboard, groups, and focus. Replace the inline search and the palette button with one button that looks like the search field. Merge `global-search.ts` into the palette. Each kind of result is loaded and fails independently. Ctrl+K and Cmd+K open it. The existing shortcut `/` also opens it, so that no habit breaks. On narrow screens, the button is an icon.

Issues and pull requests use their existing list endpoints with `search`, five results each. A leading `#` is removed. Exact numbers come first.

**Alternatives**: A new combined search endpoint saves requests, but duplicates the authorization of five resources. It can follow later if SC-006 is not met.

## R9: Documentation links

**Decision**: One typed map in the web application contains path and section for each settings area and guide. `scripts/check-docs.ts` reads the map and checks that file and heading exist. The base address is `https://tobiaswaelde.github.io/ezrepo/`. Links open in a new tab and say so to screen readers.

## R10: Guide engine

**Decision**: Build a small engine with the existing Nuxt UI components: a `GuideSpotlight` with four dimmed areas around the target, and a `UPopover` that uses the target as `reference`. On narrow screens, the bubble becomes a sheet at the lower edge. Targets are marked with `data-guide="<name>"`.

**Rationale**: The setup guide continues inside dialogs such as the one for adding a repository. Nuxt UI traps the focus in its dialogs. The guide must therefore use the same layers, so that both the dialog and the bubble stay usable. It also uses the same colors, dark mode, and translations.

**Result of the prototype (T029)**: The dialog case works, so `driver.js` is not needed. The popover provides the layer and the focus above an open dialog. The guide calculates the position itself, because the popover can cover a target that is as large as a dialog.

**Alternatives**: `driver.js` 1.14.0 is small and MIT licensed, but its overlay is outside the layers of Nuxt UI and conflicts with the focus trap in dialogs. This was concluded from its design, not tested. If the prototype in T029 fails, it is the fallback for page guides without dialogs.

## R11: Status of guides

**Decision**: Store finished and skipped guides per user in the database, together with the preference for the automatic start. Guide definitions stay in the web application. The API validates the key against a list that both applications test against each other. A higher version of a guide marks it as updated in the help window, but does not start it again.

**Rationale**: `localStorage` would show all guides again in each browser. FR-021 excludes this.

**Setup progress** is derived from existing records: provider account, enabled repository, configured webhook secret, and received webhook delivery. A stored progress could contradict the real state.

## R12: Access to guides

**Decision**: Guides use the same rules as the navigation and the route middleware. They move to one shared function, so that a page and its guide cannot differ. This only controls what is shown. The API enforces access to the data as before and refuses to store a guide for a function that the role does not have.
