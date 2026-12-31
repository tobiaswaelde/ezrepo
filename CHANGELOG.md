# Changelog

## 1.8.0

### Minor Changes

- d3a8315: Group the events of a notification channel by area, and turn a whole area on or off with one checkbox.
- d3a8315: Approve several package updates at once, also across repositories, and follow their progress without leaving the table.
  Open issues, pull requests, alerts, repositories, and approved updates with a click on their row.

### Patch Changes

- 9c75460: Show and log why a notification through Apprise failed, without exposing tokens or destination URLs.
- d3a8315: Name expired browser push subscriptions as the reason of a failed test, and hint that the operating system can block
  notifications from the browser.
- 54d548f: Open an item with a click on its row even if the column with its link is hidden, highlight such rows, and show an icon for the state of an approved package update.

## 1.7.0

### Minor Changes

- c6349c5: Collapse the groups in the sidebar by default. Only the group of the current page is expanded, and a collapsed group shows the combined counter of its pages.

### Patch Changes

- 0319467: Open the dashboard instead of an error page when users without the administrator role open the address of the users or provider accounts page.
- 13ed520: Explain why browser push is unavailable, repair outdated devices, and report browser push as delivered only when a device was reached.
- 074c45a: Return the correct value of `canManage` when an administrator creates or updates a notification channel through the API.
- 0e0ffe8: Synchronize GitHub repositories with Dependabot alerts again. If GitHub rejects one type of security alert, the other types and workflow runs are still synchronized.
- e29fb0f: Show the reason why an approval is not possible yet as a warning in the inbox.
- e29fb0f: Show the buttons and filter fields of the inbox in the default size on wide screens, and wrap the decision buttons when there is not enough space.
- 9e20cc7: Answer requests with a repeated search term or a token name that is not text with a validation message instead of an internal error.
- 8a315f6: Announce the switch for OIDC sign-in in the authentication settings with its name and description to screen readers.
- 6f75ee9: Explain in the automation guide how to show the chats of the agent under their project in OpenChamber.
- 1618cb4: Update the Query Kit tables to 4.3.4. The switches that show or hide table columns now have unique names for screen readers, and the fix for grouped tables comes from the released package instead of a local patch.
- 7e48ccb: Make warning alerts, badges, and hints readable in light mode.
- 189afce: Find the actions for adding a repository, provider account, or notification channel in the search by the text of their button too.
- 3d413be: Describe the complete workflow in the built-in prompts for agents, so that they no longer need the coding-workflow skill.
- f7afaec: Remove the update banner. New versions of the web application now take effect without a prompt, and open pages keep unsaved input.
- 8d1e47a: Keep the opened page and offer to try again while ezRepo is temporarily unavailable, instead of opening the sign-in page.
- 44142e7: Describe which tokens ezRepo and the n8n workflows need, how one token covers all repositories, and where to enter each one.

## 1.6.0

### Minor Changes

- c175b1c: Let an agent plan approved issues in GitHub repositories. After your approval, a runner in your own network starts OpenCode,
  Claude Code, Codex, or your own script in an isolated container. It commits the plan to a new branch and posts it on the
  issue. You read the plan in the inbox, approve it, or request changes in the same chat. The automation is off by default.

  System administrators choose the agent of a repository under **Coding agent** and change the prompts for agents under
  **Settings** > **Prompts**. Managers can change the prompts of their repositories. The guide "Automation" describes the
  setup and the risks, including a check of the workflows that start with every push.

  This release changes the database. Run the migrations as described in the upgrade instructions. If you use the runner for
  package updates, copy the new file `changes.mjs` next to `apply.mjs` when you update its scripts.

### Patch Changes

- bd5bebd: Show the full names of the inbox views on narrow phones. Some browsers cut off the German label "Zu entscheiden".
- 219736d: Add a test environment for contributors with ezRepo, n8n, and a Cloudflare Tunnel that publishes only the webhooks. The
  published images do not change.

## 1.5.0

### Minor Changes

- 58d14ef: Open the matching documentation from every settings area. A book icon in the settings, in the settings of a repository,
  and on the pages for provider accounts, users, and notifications leads to the section that describes them. The
  documentation is revised and has new pages for settings, tables and search, and troubleshooting. It also describes how to
  add the first repository with a webhook.
- ed4f4ce: Learn ezRepo with short guides. A guide starts on the first visit of a page and highlights its most important functions.
  **Help** in the user menu lists all guides for your role, plays them again, and turns the automatic start off. In an empty
  installation, a setup guide leads system administrators from the first provider account to the first webhook delivery.

  This release changes the database. Run the migrations as described in the upgrade instructions. Existing users also see the
  guides on their next visit.

- 64a3028: Find your way around the page of a repository more easily. The overview shows the synchronization and the latest activity.
  System administrators find the settings in the tabs **General**, **Webhook**, **Updates and automation**, and **Members**.
  The scrollbar of this and all other pages is now at the edge of the window.

### Patch Changes

- 4b5a9a7: Answer a malformed ID in the path of an API request with status 400 instead of an internal server error, and explain in
  the response when a request body is too large.
- 254b2fd: Answer requests with a duplicate value or a record that is still in use with status 409, and requests for a missing
  record with status 404, instead of an internal server error. The API also logs unexpected errors with their type and
  location, but without their message, because it can contain stored values.
- c39e966: Offer the permission "Merge approved pull requests" when a system administrator creates a token for a runner.
- 13f15d8: Stop reporting wrong credentials when signing in fails for another reason, such as a missing database update.
- 13f15d8: Keep the browser's Back button and quick clicks working while a table is still loading.
- 6296470: Update `node-forge` to 1.5.0 to fix known vulnerabilities in the checks of certificates.

## 1.4.0

### Minor Changes

- 69302bf: Create API tokens with selected permissions and repositories, for example for a runner in your own network. New runners use
  such a token; tokens of existing runners still work for package updates. Show the status of issues and pull requests as
  configurable labels in GitHub repositories with the new n8n workflow. Labels are off by default for each repository.
- 431f0b1: Group every table by status, repository, provider, and further fields, with up to two levels and the number of entries
  per group. Tables switch between pages and infinite scroll, and ezRepo remembers the choice. The pages for approvals and
  jobs are now tables with search, sorting, and filters. Restrict the notification delivery history to users who may read
  it: before, every signed-in user could request it from the API.
- 5cebd09: Merge approved GitHub pull requests with a runner in your own network. After your approval, the runner merges exactly the approved commit once all checks have passed. The inbox shows why a pull request cannot be approved or was not merged. The automation is off by default for each repository.
- 0894f7a: Combine search and command palette. The search in the app bar opens with a click, Ctrl+K, Cmd+K, or `/`, and finds
  pages, actions, repositories, issues, pull requests, workflow runs, and provider accounts. A number such as `#264` shows
  the matching issues and pull requests first. When one kind of result cannot be loaded, the others stay and you can try
  again. New actions add a notification channel, change the color mode or language, open the documentation, and sign out.
  The user menu button shows only the profile picture and the full name.

### Patch Changes

- 5dbf3c6: Show collapsible sections and other safe HTML in descriptions and comments, make the inbox views easier to tell apart, and find numbers and words like "true" in the search and filters of lists.

## 1.3.0

### Minor Changes

- d5cbef3: Show one message with a retry for everything that failed to load on a page, without horizontal scrolling, and no longer
  present failed lists as empty. Detect missing database migrations: ezRepo explains the problem in one banner, pauses
  background jobs, and continues without a restart after the update. Error responses no longer contain database details.

### Patch Changes

- 0da41f6: Accept only documented fields and options for filters and sort orders in lists.

## 1.2.0

### Minor Changes

- 2e36339: Add an inbox to read, approve, and reject issues and pull requests on a computer or a phone. Approvals expire when the content changes. New notifications report entries that need a decision and automatic status changes, and digests start with the number of new, completed, and open entries.

## 1.1.0

### Minor Changes

- 0b4a289: Approve package updates in ezRepo and let your own n8n runner apply them. The runner creates one pull request with exactly the approved versions, merges patch and minor updates after all checks pass, and waits for a second confirmation before it merges a major update. Failed checks are repaired with configured rules or reported to the maintainers, and each request shows its complete history. ezRepo itself still never writes to a provider.
- 0116605: Allow one AI repair when an approved package update still fails after all repair rules. A manager confirms the commit, and your own n8n runner starts a time-limited session in a linked OpenCode 2 project. The session can only edit files, the runner checks and pushes the result, and the merge always waits for a confirmation. Without a linked project, nothing changes.
- 49ea90f: Show new versions of the packages your repositories use on the new **Package updates** page, with security updates first. An external n8n runner finds them, and system administrators manage runners in the settings. Notification channels can subscribe to new package versions.
- 9f644ec: Collect notifications in an hourly or daily digest per channel. Security alerts from a selectable severity are still sent immediately. Add Telegram as a guided notification channel, and show the names of security alerts in the delivery history.

### Patch Changes

- 5a4eba3: Fix known security vulnerabilities in dependencies, including Nuxt, vue-i18n, axios, DOMPurify, Hono, and the WebSocket server.

## 1.0.1

### Patch Changes

- dcf3b82: Align the dependency graph with the newly published VueUse-compatible Querry libraries. Scope legacy documentation-tool security overrides to their actual parent packages so modern application peers retain supported versions.

## 1.0.0

### Major Changes

- b864610: Update stable dependencies and security fixes, and move development, CI, and application images to Node.js 26 LTS. Application container runtimes use Node.js 26; published library and VS Code host compatibility is preserved. TypeScript 7 builds use the TypeScript 6 compatibility API for lint and test tooling.

  Refresh compatible transitive security fixes without forcing incompatible Minimatch or Glob major versions into their upstream consumers.

## 0.8.2

### Patch Changes

- c25de60: Update compatible npm dependencies, remediate transitive security advisories, and restore the shared CI lint check.
- 6e2cef6: Hide stale workflow approval requests after their pull request is closed or merged.
- 80fc8fd: Add optional OpenID Connect sign-in with PKCE, group-based roles, and a secure browser session handoff.

## 0.8.1

### Patch Changes

- 4393654: Persist long-running workflow durations without integer overflow and restore notification channel table loading.

## 0.8.0

### Minor Changes

- 8063e88: Track read-only dependency, code scanning, and secret scanning alerts across supported providers.

## 0.7.1

### Patch Changes

- eaa4dfe: Expand workflow-run tables to fill the available page width.

## 0.7.0

### Minor Changes

- 958b7b7: Add configurable global and repository retention for closed issues and pull requests.
- 1dfc8bb: Preview workflow notification rules and show distinct provider synchronization failures.

### Patch Changes

- 0cb6e37: Reconcile every active workflow run during repository synchronization and mark provider-missing runs as unknown.
- 0d7bd35: Prevent wide workflow-run tables from collapsing at narrow viewport widths and expand focused browser accessibility
  coverage.
- e38c427: Update supported tooling, frontend, and API dependencies while preserving compatibility pins.

## 0.6.0

### Minor Changes

- d8c532f: Add permission-aware repository detail pages with synchronization freshness, recent activity, and provider links.

### Patch Changes

- 2f2ecfc: Persist the Jobs table page size alongside the existing per-table filters and pagination preferences.

## 0.5.4

### Patch Changes

- be872b4: Refine the dashboard and sidebar with notification subitems, live attention badges, and a subtle update indicator.

## 0.5.3

### Patch Changes

- b6705ee: Document API functions and methods with complete TSDoc, enforce documentation coverage during linting, and clarify avatar downloads, synchronization, and notification delivery with focused helper methods.
- b1abd14: Reconcile legacy branch-scoped workflow runs with pull requests and hide completed change requests from Needs Attention.

## 0.5.2

### Patch Changes

- 7366fd4: Prevent excessive backtracking while validating notification email addresses.

## 0.5.1

### Patch Changes

- 999cbe1: Fix API startup by providing repository workflow filters to the notifications module.

## 0.5.0

### Minor Changes

- e087053: Replace repository-scoped notification rules with global channels that directly subscribe to workflow, pull-request,
  and issue lifecycle events, including optional repository and workflow filters and multi-user browser push.

### Patch Changes

- d200ec8: Make dashboard KPI cards keyboard-accessible links to the relevant filtered overview and update the Querry Kit
  packages.
- 8696ddf: Add a localized keyboard-shortcuts dialog to the user menu and share global shortcut definitions with their handlers.

## 0.4.1

### Patch Changes

- 0a600a5: Keep the repository webhook status column out of API field projections.

## 0.4.0

### Minor Changes

- 1119e3f: Move webhook callback URLs, encrypted secrets, and delivery status from provider accounts to individual repositories.
  Existing provider-account webhook configurations are removed during migration and must be recreated per repository.

## 0.3.0

### Minor Changes

- 2709d76: Add routed notification channel, rule, and delivery-history management with guided Apprise transports and optional
  native browser push.

### Patch Changes

- 7bcfeb8: Add installable PWA support with generated application icons, online-only caching, and a localized update prompt.
- f005d74: Bundle all web application icons into the client build and disable runtime icon CDN requests.

## 0.2.9

### Patch Changes

- e46a414: Keep the provider webhook status column from being requested as a persisted provider-account field.

## 0.2.8

### Patch Changes

- ac08969: Add secure provider webhook setup controls and refresh open workflow tables after synchronized data changes.

## 0.2.7

### Patch Changes

- 652b7ac: Refresh failed workflow runs, preserve synchronization cursors, and fully paginate provider results so resolved
  failures leave Needs attention reliably.
- 90d79c4: Expand the VitePress user guide and add ezRepo branding to the documentation landing page.

## 0.2.6

### Patch Changes

- b03e7ba: Add pull-request tracking with workflow status and provider approval visibility.
- b03e7ba: Add permission-aware read-only issue synchronization, filtering, summaries, and detail views.
- 42c2077: Split every Prisma model and enum into its own schema file.
- 17fd0e0: Add a permission-aware repository synchronization jobs console and group the sidebar navigation.

## 0.2.5

### Patch Changes

- b082487: Add the ezRepo logo and favicon, and recognize Changesets release tags in the update check.

## 0.2.4

### Patch Changes

- 27e9cce: Show workflow names alongside run titles in workflow-run tables.
- 6841b37: Resolve GitHub pull-request workflow failures whose Action payload omits the associated pull request.

## 0.2.3

### Patch Changes

- f29c7f9: Queue an initial workflow synchronization for newly tracked repositories and add a manual workflow retrieval action.

## 0.2.2

### Patch Changes

- 67cd92f: Move API and web container health checks into their Docker images.

## 0.2.1

### Patch Changes

- a06a9b1: Fix the release deployment workflow so it can publish API and web images to GitHub Container Registry.

## 0.2.0

### Minor Changes

- 572d86c: Add a permission-aware command palette for navigation, resource search, and existing creation workflows.
- a963004: Add permission-aware workflow health metrics, repository health ranking, an accessible status distribution, and a
  more readable dashboard trend visualization.
- 36676e2: Add OAuth and personal-access-token provider account setup, improve the administration experience, and add browser-backed form validation.
- 81f01bd: Standardize authenticated pages on a shared full-page toolbar and breadcrumb layout, add dismissible introductory
  banners with per-user persistence, and let users restore hidden introductions from settings.
- e7b83bd: Move repository configuration into a deep-linkable dialog and add tooltips to table row actions.
- 1e361be: Search permission-aware provider accounts, repositories, workflow runs, and navigation from one responsive global search.
- b987d7a: Use one permission-aware navigation definition for workflow-run sidebar children and global search destinations.
- 77c6690: Add an authorized, server-paginated needs-attention workflow-run view and limit the matching dashboard preview to the
  15 newest failures.
- b987d7a: Promote repositories to permission-aware top-level navigation with assigned read-only views for non-administrators.
- bd68d4e: Promote repositories to canonical top-level routes while preserving redirects from legacy administration URLs.
- f7a0a58: Add a production Docker Compose stack with PostgreSQL, Prisma migrations, API and web readiness checks, and release smoke-test support.
- 41de66b: Add permission-aware read-only MCP access with user-managed bearer tokens and operational workflow tools.
- 142e936: Replace transport-specific notification channels with encrypted Apprise URLs.

### Patch Changes

- 5c9f126: Rename the visible application branding to ezRepo and point users to the renamed GitHub repository.
- c57496a: Retry failed notification deliveries with bounded exponential backoff and persisted attempt history.
- 4fd5744: Upgrade Changesets CLI and release action together with the v3 workflow inputs.
- bc0c144: Encrypt provider credentials through a dedicated AES-GCM service.
- beec73e: Add browser coverage for sign-in redirects, role-aware navigation, and dashboard states.
- 2ef790f: Add an authorized dashboard summary of workflows whose latest terminal run failed.
- d55047c: Add the workflow dashboard with latest runs, failures, and trend charts.
- 73fa065: Keep Dependabot major updates separate from grouped minor and patch updates.
- fde99ab: Refresh compatible workspace dependencies while preserving the supported TypeScript and Node.js versions.
- 4c2440d: Publish the project documentation as a validated VitePress site on GitHub Pages.
- b7e29d0: Add repository-scoped notification channel persistence and API configuration endpoints.
- 2f8fe30: Add recorded GitHub, GitLab, and Forgejo adapter and webhook fixtures to the API test suite.
- fc51c72: Add provider-backed repository discovery and a multi-stage repository administration dialog.
- bb5ff57: Add repository workflow configuration and a filterable workflow-runs history view.
- fd919aa: Show the all-time workflow runtime on the dashboard, including repository-scoped retention history.
- 3f0cc3a: Align workflow administration tables with the compact tenant layout and persistent right-pinned actions.
- 340c866: Update Querry Kit Nuxt UI and use its shared toolbar for administration tables and workflow runs.
- 982a60c: Add read-only GitHub Actions repository and workflow run adapter support.
- 65378d6: Add read-only Forgejo Actions adapter support with version capability errors.
- 5e78f7e: Align the web dashboard layout with the Machine Admin application.
- 3bae2c8: Refresh renamed repository metadata automatically during synchronization and manually from repository details.
- 8721285: Simplify workflow run tables, show workflow-run counts for repositories, support searchable multi-repository
  selection, show loading feedback for API-backed actions, and add a live global API status bar with provider
  synchronization progress.
  Add administrative global settings for workflow-run retention and a shared selectable 24-hour date/time format.
  Only show a failing workflow when its newest provider run in the same repository is still failed.
  Show approval-gated workflows in a highlighted dashboard card and a searchable detail page with read-only provider
  and pull-request links.
- 2976195: Debounce webhook synchronization through a durable queue, honor provider rate limits, and use a 30-minute fallback
  polling interval.
- 5142879: Track provider workflows separately from their runs and limit needs-attention failures to stable execution contexts.
- aa0c348: Replace usable environment-template secrets with intentionally invalid placeholders.
- fbaa20e: Add authorized success and error workflow-run trends for requested UTC time ranges.
- 519077f: Validate email, Gotify, and ntfy channel configuration and encrypt write-only notification credentials.
- 7e5368d: Add Node 24 production Dockerfiles for the API and web applications.
- 02ee3ed: Expose notification delivery history only to authorized repository managers and system administrators.
- f357232: Fix API development startup by providing authorization dependencies to the MCP token controller.
- 5142879: Generate release changelogs from pending Changesets.
- 4432f70: Resolve known vulnerabilities in transitive API and web dependencies.
- 08e7319: Add uploadable, cropped user avatars and repository member avatar groups.
- 8119ca9: Add scheduled incremental provider synchronization with bounded retries.
- 0743cf2: Add CodeQL security analysis for application source and GitHub Actions workflows.
- 3434800: Document all ezRepo API environment variables and their validation constraints.
- c92a3e7: Report database and persisted provider synchronization status from the health endpoint.
- 725a9f7: Make full workspace validation exclude the recursive root project and always run API tests in test mode.
- 0ddc7d8: Exclude superseded workflow runs from approval queues, active dashboard counts, and provider refreshes.
- bffe8ef: Add the web sign-in form and authenticated application layout.
- 4249a2b: Fix Forgejo Actions synchronization by mapping the native workflow-run response, preserving pull-request context and
  approval state, and bounding incremental pagination.
- bde0b96: Add read-only Gitea Actions synchronization, signed webhook handling, and self-hosted provider account setup.
- 39e655c: Enforce and verify repository membership restrictions for every dashboard aggregate.
- 0b5f5e2: Add a typed web API client with bearer authentication and browser timezone headers.
- 5391163: Redesign provider-account administration with Query Kit tables, verified credentials, optional base URLs, and aligned navigation controls.
- 7601f67: Ensure pull-request test workflows fetch Changesets' local main reference.
- dfa70d2: Add global and repository-specific workflow run retention cleanup.
- 59ecec0: Add read-only GitLab project and pipeline adapter support.
- 7ed78a7: Deliver pending notifications through SMTP email, Gotify, and ntfy channel adapters.
- 28beb6d: Group workspace dependency updates so Dependabot retains a consistent pnpm lockfile.
- a07af96: Verify current Forgejo webhook signatures and delivery IDs while retaining Gitea compatibility.
- c2366d8: Create idempotent notification delivery records for matching workflow runs.
- de1d8b3: Add notification channel, rule, and delivery history screens.
- e507643: Add an authorized dashboard endpoint for the ten newest workflow runs.
- c3cb555: Package the API Prisma client, migrations, and production dependencies in the Docker image.
- b6110a1: Add system administrator provider-account management endpoints.
- bdc6c61: Add provider account administration screens.
- b3a50c7: Add repository, provider, and duration filters to workflow-run tables.
- 5f6ffac: Add a route-aware Query Kit table adapter that preserves local column metadata.
- ff21f49: Evaluate matching enabled notification rules whenever a terminal workflow run is persisted.
- 64af0ae: Clear obsolete change-request workflow failures after closure or successful validation on the merge target.
- c1f7134: Restore Changesets action compatibility with the pinned v2 CLI.
- ff526f6: Add persisted web authentication state, current-user refresh, and global route guards.
- b37d9b2: Verify current GitLab HMAC webhook signing tokens and preserve their delivery IDs for idempotency.
- c58f0b0: Prevent repository-scoped data access without a membership and validate workflow-run authorization against PostgreSQL.
- d67d592: Add workflow-run query, dashboard, and retention indexes.
- 6bdfe81: Add system administrator repository tracking configuration endpoints.
- 39c7e0f: Add repository tracking administration screens.
- c233ea8: Resolve security vulnerabilities in transitive Vite, esbuild, and smol-toml dependencies.
- 4f9cab5: Harden remote avatar downloads and refresh compatible dependencies.
- 5d48bde: Add guided first-run administrator setup, password management, and secure local password recovery.
- 911920e: Accept verified GitHub, GitLab, and Forgejo webhooks for idempotent targeted workflow synchronization.
- 338a6e5: Expand the web interface with Spanish, French, Italian, Dutch, Polish, and Portuguese translations and persistent locale selection.
- d5c5278: Define the read-only provider adapter contract.
- 6c20836: Strengthen unit-test coverage for workflow status normalization, retention policies, and credential integrity.
- e07ce7f: Centralize provider workflow status normalization while retaining raw statuses.
- cd6187e: Include safe workflow, repository, and provider context in dashboard run DTOs.
- a1021b5: Add safe API DTOs and ability-aware resource mappings.
- e511268: Show dashboard workflow successes and errors as responsive stacked bars.
- e8ce290: Keep full-page toolbars fixed below the application header while the page content scrolls independently, and let the
  dashboard use the complete available panel width.
- 206e383: Add authorized paginated, searchable, filterable, and sortable workflow-run queries.
- 35c5017: Align repository and user administration with the full-page Query Kit table layout and server-side resource queries.
- dae3cf1: Configure reviewed Dependabot updates for workspace dependencies and GitHub Actions.
- 9aeeea1: Document production deployment, reverse-proxy TLS, upgrade, backup, restore, and rollback procedures.
- 1e74fa9: Split settings into focused tabs and let users manage their personal names and login username.
- 5cc8b26: Present dismissible introductions as compact toolbars on full-page table views.
- 4b08d43: Improve the web interface structure with modular dashboard and repository components and enforce readable Vue formatting.
- 17a4cae: Add typed web API resource contracts and Query Kit endpoint wrappers.
- 30ec96c: Document manual signed webhook setup for GitHub, GitLab, and Forgejo.
- e525e8c: Add repository-scoped workflow notification rules with outcome and channel selection.
- e8ce290: Update Querry Kit Nuxt UI to version 3.3.1.
- 5d86933: Add system administrator user management endpoints.
- 0bab987: Add system user administration screens.
- d5bf0b7: Align the awaiting-approval workflow view with the full-page workflow-run table layout.
- 2c1dc3f: Verify idempotent workflow-run persistence for repeated provider synchronization.
- 4b1c711: Localize web administration and notification screens in English and German.
- c578682: Add the Nuxt 4 dashboard application foundation with UI, state, i18n, and Query Kit dependencies.

All notable changes to ezRepo are documented in this file by Changesets.
