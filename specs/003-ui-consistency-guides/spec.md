# Feature Specification: Consistent Interface, Grouped Tables, Search, and Guides

**Feature Branch**: `266-smooth-out-the-ui-page-errors-grouped-tables-unified-search-docs-links-and-guides` (planning)

**Created**: 2026-12-29

**Status**: Planned. Implementation needs a separate approval

**Input**: User description: "Create a plan to smooth out the UI. (1) duplicate error message, (2) error while loading, (3) no spacing below the alert, (4–8) alert too wide, page scrolls. Also: grouping in all tables by enum values or relations; infinite scroll in all tables; unify the search and the command palette in the navbar (looks like the search, shortcut Ctrl+K, finds navigation, actions, repositories, issues, and pull requests); rework the documentation and link the matching page from each setting; show only the profile picture and the full name in the user menu; guide the user through the setup of the first repository with a webhook, skippable and available again later; show a short guide on the first visit of a page that points to where to click; a help button in the user menu opens all guides, plays the selected one, and opens its page; show only guides for functions that the user can access."

## Current State

| Screenshot | Page                                                                     | Finding                                                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1          | Updates                                                                  | Two parts of the page fail and each shows its own message, so the page shows two nearly identical errors.                                                                                                                 |
| 2          | Workflow runs                                                            | The repository filter cannot be loaded. The same cause very likely breaks the pages in the other screenshots, see [research R1](./research.md#r1-cause-of-the-loading-errors).                                            |
| 3          | Awaiting approval                                                        | The notice has no space below it.                                                                                                                                                                                         |
| 4–8        | Issues, pull requests, repositories, notifications, notification history | The error message is wider than the page. Measured in a browser at 1169 and 390 pixels, these five pages overflow by 16 to 48 pixels. The other pages that were measured do not, but some use the same markup for errors. |

Tables can be sorted, filtered, and paged, but not grouped or scrolled endlessly. The navbar has a search field and a separate command palette with different content. Settings do not link to the documentation. There are no guides.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See consistent pages and understandable errors (Priority: P1) 🎯 MVP

As a user, I want every page to fit the window and to tell me once what went wrong, so that I can act on it.

**Why this priority**: These are visible defects in the current release. The loading errors make several pages unusable.

**Independent Test**: Make the requests of each page fail one by one and together, at a phone and a desktop width. Then run a new version against a database that was not migrated.

**Acceptance Scenarios**:

1. **Given** any page and any combination of failed requests, **When** the page is shown, **Then** it has no horizontal scrollbar and equal spacing around every message.
2. **Given** several failed parts of a page, **When** the page is shown, **Then** one message names the affected parts and offers one retry for all of them.
3. **Given** only the filter options failed, **When** the list loaded, **Then** the list is shown and the message names only the filter.
4. **Given** a list failed to load, **When** the page is shown, **Then** it does not claim that there are no entries.
5. **Given** the database is older than the application, **When** a user opens ezRepo, **Then** one message says that the database update is missing. An administrator also sees a link to the upgrade instructions.
6. **Given** the missing database update was applied, **When** the user retries, **Then** the application works without a restart.

---

### User Story 2 - Group tables and scroll through all entries (Priority: P2)

As a user, I want to group every table and to load more rows while I scroll, so that I can find patterns without paging.

**Why this priority**: It improves the daily work on every list, but depends on the common page structure of the first story.

**Independent Test**: Group each table by each offered field, compare the counts with the filtered total, and scroll through more than two pages with and without grouping.

**Acceptance Scenarios**:

1. **Given** a table, **When** the user opens the grouping menu, **Then** it offers every field of that table from the [grouping contract](./contracts/table-grouping.md), at least all statuses and types and the related repository, account, author, or channel.
2. **Given** a grouping, **When** a group is shown, **Then** it has a translated or readable name and the number of its entries that the user can access.
3. **Given** two grouping fields, **When** a group is opened, **Then** it shows its subgroups and then its rows.
4. **Given** infinite scroll, **When** the user reaches the end of the loaded rows, **Then** the next rows follow without duplicates until all are loaded.
5. **Given** a failed request for more rows, **When** the user retries, **Then** the rows already loaded stay visible.
6. **Given** a chosen grouping and loading mode, **When** the user returns to the page, **Then** both are still set.
7. **Given** a filter, search, or sorting, **When** grouping is active, **Then** groups, counts, and rows respect it.

---

### User Story 3 - Find everything in one place (Priority: P3)

As a user, I want one search that finds pages, actions, repositories, issues, and pull requests, so that I do not have to choose between two tools.

**Why this priority**: It simplifies the navbar and adds issues and pull requests to the search.

**Independent Test**: Open the search with the mouse and the keyboard and find one entry of each kind by name and by number.

**Acceptance Scenarios**:

1. **Given** any page, **When** the user looks at the navbar, **Then** there is one element that looks like a search field and shows the shortcut.
2. **Given** any page, **When** the user presses Ctrl+K or Cmd+K or selects the field, **Then** the same search opens and is ready for input.
3. **Given** the term `#264` or `264`, **When** the user searches, **Then** issues and pull requests with this number come first.
4. **Given** one kind of result fails, **When** the user searches, **Then** the other results are shown and the failed kind is named.
5. **Given** a user without access to a repository, **When** the user searches for its content, **Then** nothing of it is shown.
6. **Given** the user menu, **When** it is shown, **Then** its button contains only the profile picture and the full name.

---

### User Story 4 - Get help from the matching documentation page (Priority: P4)

As a user, I want each setting to link to its documentation, so that I can look up details without searching.

**Why this priority**: The guides of the next story link to these pages.

**Independent Test**: Open the help link of every settings area and check that the page describes exactly this area.

**Acceptance Scenarios**:

1. **Given** any settings area, **When** the user selects its help link, **Then** the matching section of the documentation opens in a new tab.
2. **Given** a renamed or removed documentation section, **When** the checks run, **Then** they fail and name the broken link.
3. **Given** the documentation, **When** a user looks for a function of this release, **Then** it is described, including grouping, search, guides, and the message about a missing database update.

---

### User Story 5 - Be guided through setup and new pages (Priority: P5)

As a new user, I want guides that show me where to click, so that I can use ezRepo without reading the documentation first.

**Why this priority**: It has the largest effort and builds on the final pages, links, and search.

**Independent Test**: Start with an empty installation and follow the setup guide until the first webhook delivery. Then sign in as a viewer, visit two pages for the first time, and replay a skipped guide from the help window.

**Acceptance Scenarios**:

1. **Given** an administrator and no repository, **When** the administrator signs in, **Then** the setup guide offers to connect a provider account, add a repository, set up its webhook, and check the first delivery.
2. **Given** a running guide, **When** a step is shown, **Then** the page is dimmed, the element to use is highlighted and usable, and a bubble next to it explains the step and shows the progress.
3. **Given** a step that needs an action, **When** the user completes it, **Then** the guide continues by itself.
4. **Given** the setup guide, **When** the user skips it, **Then** it does not open by itself again, but can be continued from the settings and from the help window at the first open step.
5. **Given** a page that the user has not visited, **When** the user opens it, **Then** a short guide explains it once.
6. **Given** the help window, **When** the user selects a guide, **Then** its page opens and the guide plays, even if it was finished, skipped, or hidden before.
7. **Given** a user without access to a function, **When** the user opens the help window, **Then** no guide for this function is listed or offered.
8. **Given** the option not to show guides automatically, **When** the user opens a new page, **Then** no guide starts. The help window still offers all guides.
9. **Given** another browser, **When** the user signs in, **Then** guides that were finished or skipped do not start again.

### Edge Cases

- **No entry for a guide**: A guide for a detail page needs at least one entry. Without one, the help window shows the guide as unavailable and says why.
- **Missing target**: If the target of a step does not appear within a few seconds or is hidden on this screen, the bubble is shown without highlight or the step is skipped, as defined for the step.
- **Several guides**: Only one guide runs at a time. The setup guide goes first. An open dialog or unsaved form prevents an automatic start.
- **Leaving a guide**: Navigation to another page ends a page guide. The setup guide pauses and can be continued.
- **Webhook without public address**: The setup guide explains that the provider must reach ezRepo. The webhook step can be skipped, because polling also works.
- **Changing data**: Rows can move while the user scrolls. A row is never shown twice in the same list or group.
- **Empty values**: Entries without author, repository, or status form their own group with a clear name.
- **Large groups**: Groups load their rows only when they are opened.
- **Older browser state**: Table settings saved by the current version stay valid.
- **Newer database than application**: After a rollback, ezRepo keeps its current behavior and does not block.

## Requirements _(mandatory)_

### Functional Requirements

**Pages and errors**

- **FR-001**: No page may scroll horizontally between 360 and 1920 pixels, in any state. Wide tables scroll inside their own area.
- **FR-002**: All pages MUST use one common area for page messages with the same spacing.
- **FR-003**: A page MUST show one message for all loading errors. It names the affected parts and has one retry.
- **FR-004**: A message MUST name only parts that failed. Lists that failed MUST NOT show the text for an empty list.
- **FR-005**: ezRepo MUST detect a database with missing updates, report it in its health status, and refuse requests that depend on it with one stable error.
- **FR-006**: Users MUST see the missing database update as one message on every page, and the status bar MUST NOT report normal operation. Only administrators see the link to the instructions.
- **FR-007**: Error responses MUST NOT contain names of database tables or columns.

**Tables**

- **FR-008**: Every table MUST offer grouping by each field listed for it in the grouping contract, with up to two levels.
- **FR-009**: Groups, counts, and names MUST contain only data that the user can access. Fields that a user cannot see MUST NOT be offered or accepted for grouping.
- **FR-010**: Every table that loads its rows in pages MUST offer infinite scroll in addition to pages, also inside groups.
- **FR-011**: Grouping, loading mode, open groups, sorting, filters, and columns MUST be kept per table in the browser.
- **FR-012**: Existing functions MUST stay available in grouped tables: selection, row actions, badges, column options, and live updates.

**Search and user menu**

- **FR-013**: The navbar MUST contain one search element with the look of a search field and the shortcut Ctrl+K or Cmd+K. It opens the only search window.
- **FR-014**: The search MUST find navigation, actions, repositories, issues, and pull requests. Existing results for provider accounts and workflow runs stay available after them.
- **FR-015**: The search MUST respect the permissions of the user and MUST show partial results if one kind fails.
- **FR-016**: The button of the user menu MUST show only the profile picture and the full name. Without a full name, it shows the username.

**Documentation**

- **FR-017**: Every settings area MUST link to its section of the documentation, as listed in the [documentation contract](./contracts/documentation-links.md).
- **FR-018**: The documentation MUST describe all current pages and settings and the functions of this feature. An automatic check MUST find links from ezRepo to missing pages or sections.

**Guides**

- **FR-019**: ezRepo MUST offer a setup guide for the first repository: provider account, repository, webhook, first delivery. Completed steps are recognized from the actual data.
- **FR-020**: ezRepo MUST offer a guide for every page in the navigation and every settings area, as listed in the [guide contract](./contracts/guides.md).
- **FR-021**: A page guide MUST start by itself on the first visit only. Finished and skipped guides MUST be remembered per user across browsers.
- **FR-022**: Every guide MUST be skippable at any step. Users MUST be able to turn off the automatic start for all guides and turn it on again.
- **FR-023**: The user menu MUST contain a help entry. It opens a window with all guides that the user can access, their status, and a link to the documentation. Selecting a guide opens its page and plays it.
- **FR-024**: The setup guide MUST be available from the settings and the help window after it was skipped or finished.
- **FR-025**: Guides MUST be listed, started, and stored only for functions that the user can access.
- **FR-026**: Guides MUST work with the keyboard and a screen reader, respect reduced motion, and fit a width of 360 pixels.
- **FR-027**: Guides MUST NOT change anything at a provider or submit a form for the user.

### Key Entities

- **Guide**: A named sequence of steps for one page or for the setup, with a version and the access it needs. Part of the application, not editable.
- **Guide status**: Whether a user finished or skipped a guide, and in which version.
- **Guide preference**: Whether guides start by themselves for a user.
- **Setup progress**: Which setup steps are complete. Derived from existing data and not stored.
- **Table group**: A value of a field with its readable name and the number of accessible entries.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: All pages have 0 pixels of horizontal overflow at 360, 390, 768, 1169, and 1440 pixels, both with and without errors.
- **SC-002**: Every tested combination of failed requests leads to at most one error message per page.
- **SC-003**: After an update with a missing database update, a user sees the actual cause on the first page they open.
- **SC-004**: 100% of the table and field combinations in the grouping contract show counts that add up to the filtered total.
- **SC-005**: A user can scroll through 1,000 entries without a duplicate or missing row in an unchanged list.
- **SC-006**: Results of all kinds appear within 1 second after typing stops, with 100 repositories and 10,000 issues and pull requests.
- **SC-007**: 100% of the settings areas link to an existing section of the documentation.
- **SC-008**: A new administrator with provider credentials at hand connects the first repository in under 10 minutes with the guide alone.
- **SC-009**: Every page guide has at most 5 steps and can be left with one action.

## Assumptions

- Pages remain the default loading mode. Infinite scroll is a choice per table.
- Relations with several values per entry, such as labels, assignees, and event subscriptions, are not offered for grouping. An entry would appear in several groups, and the counts would exceed the total. They stay available as filters.
- Small tables inside dialogs and cards load all rows at once. They get grouping, but infinite scroll has no effect there.
- The inbox is a list that is already grouped by repository and loads more entries. It gets the common messages and a guide, but no change to its grouping.
- Existing users see each page guide once after the update, because earlier visits were not recorded. They can turn this off in the first guide.
- Provider accounts and workflow runs stay searchable, although the request does not name them, so that no existing function is lost.
- Creating the webhook stays a manual step at the provider, because ezRepo only reads from providers.
- The interface texts of guides exist in all eight languages. The documentation stays in American English.

## Out of Scope

- Editable or custom guides, videos, and usage statistics about guides
- Creating webhooks or anything else at a provider
- Applying database updates from the interface
- Grouping by date intervals or by relations with several values
- A new visual design beyond the described fixes
- Changes to the workflow of the inbox and the automation of [feature 002](../002-work-item-approval/spec.md)
