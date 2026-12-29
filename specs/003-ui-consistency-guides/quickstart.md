# Quickstart: Consistent Interface, Grouped Tables, Search, and Guides

Prerequisites: The workspace is installed, a disposable PostgreSQL database is available, and test data exists for two repositories. One user can access both, one user only the first.

## Scenario 1: Pages and errors (Phase 1)

1. Open the pages of the screenshots at 1169 and 390 pixels while the API is stopped.
2. Expected: One message per page, equal spacing, no horizontal scrollbar, no text about an empty list.
3. Let only the repository filter fail on issues. Expected: The list is shown, and the message names the filter.
4. Start the current API against a database without the latest migration. Expected: `/api/health` reports `outdated`, every page shows one banner, and the status bar does not show normal operation.
5. Run `prisma migrate deploy` without restarting the API. Expected: The pages work after at most 30 seconds.

## Scenario 2: Tables (Phase 2)

1. Group pull requests by repository and then by workflow status. Expected: The counts add up to the filtered total.
2. Group issues by provider and by author. Expected: Readable names, and one group for entries without author.
3. Repeat as the second user. Expected: No group, name, or count of the other repository.
4. Switch to infinite scroll and scroll through more than two batches. Interrupt the connection once and retry.
5. Reload the page. Expected: Grouping and loading mode are kept.

## Scenario 3: Search and user menu (Phase 3)

1. Press Ctrl+K, then search for a page, an action, a repository, an issue title, and `#<number>`.
2. Block the requests for issues. Expected: Other results stay, and the group for issues offers a retry.
3. Check the button of the user menu with and without a full name.

## Scenario 4: Documentation (Phase 4)

1. Open the documentation link of every settings area.
2. Rename one linked heading and run `pnpm docs:check`. Expected: The check fails and names the link.

## Scenario 5: Guides (Phase 5)

1. Sign in as an administrator of an empty installation and follow the setup guide. The webhook needs an address that the provider can reach.
2. Skip the guide after the provider account. Continue it from the settings. Expected: It starts with the repository.
3. Sign in as a viewer. Expected: The help window lists no guide for administration, secrets, or other pages without access.
4. Visit issues for the first time, finish the guide, and sign in with another browser. Expected: It does not start again.
5. Replay the guide from another page. Expected: Issues open and the guide plays.
6. Repeat one guide with the keyboard only, at 360 pixels, and with reduced motion.
