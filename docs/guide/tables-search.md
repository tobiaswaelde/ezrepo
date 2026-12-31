---
title: Tables and search
description: Search ezRepo, run actions with the keyboard, and filter, sort, group, and scroll its tables.
---

# Tables and search

All lists in ezRepo work the same way, and one search finds pages, actions, and entries.

## Access

Every user can use the search and the tables. They only show repositories, entries, and actions that you may use. Actions
that add something are available to system administrators.

## Search and actions

Select the search at the top or press `Ctrl`+`K`, `Cmd`+`K`, or `/`. Without an entry, the search lists the pages and
actions. From two characters on, it also finds repositories, issues, pull requests, and workflow runs, and provider
accounts for system administrators. Each group shows up to five results.

![Search with results in several groups](/screenshots/search.png)

- Enter a number such as `264` or `#264` to see the issues and pull requests with this number first.
- Move with the arrow keys, open a result with `Enter`, and close the search with `Escape`.
- **Actions** add repositories, a provider account, or a notification channel, change the color mode or the language, open
  the documentation, show the keyboard shortcuts, and sign you out.

If a group cannot be loaded, the other results stay visible. Select **Try again** in this group.

### Link to a dialog

Add `?dialog=add` to the address of **Repositories**, **Provider accounts**, or **Notifications** to open the page with
the dialog for a new entry, for example `https://ezrepo.example.com/repositories?dialog=add`. This works for system
administrators.

## Filter and sort

The buttons above a table open its filters, sorting, grouping, and options. **Table options** hides, moves, and pins
columns. ezRepo remembers these settings in the browser for each table. **Reset layout** restores the columns.

Columns that do not fit can be reached by scrolling inside the table. The page itself never scrolls sideways.

## Open an entry

Click a free area of a row to open its entry. Hold `Ctrl` or `Cmd`, or use the middle mouse button, to open it in a new tab.
This works for issues, pull requests, alerts, repositories, and approved package updates. With the keyboard, use the link in
the row.

## Group entries

1. Select **Group by** and choose a field, such as the status, the repository, or the author.
2. Select **Add grouping**. A second field creates groups inside the groups.
3. Open a group to load its entries, or use the button at the lower left to open or close all groups.

![Workflow runs grouped by status](/screenshots/tables.png)

Each group shows the number of its entries. Entries without a value have their own group, such as **Without author**.
Fields with several values, such as labels, cannot be used for groups.

## Load more entries

Choose the loading mode below the table:

- **Pages** shows a fixed number of entries per page.
- **Infinite scroll** loads more entries when you reach the end of the table.

ezRepo remembers the mode for each table in this browser. When a synchronization ends, open lists load again and keep your
position.

## Keyboard shortcuts

| Keys                                   | Action                              |
| -------------------------------------- | ----------------------------------- |
| `Ctrl`+`K`, `Cmd`+`K`, `/`             | Open the search                     |
| `?`                                    | Show or hide the keyboard shortcuts |
| `Shift`+`S`                            | Sort the table                      |
| `Shift`+`F`                            | Filter the table                    |
| `Shift`+`G`                            | Group the table                     |
| `Shift`+`O`                            | Open the table options              |
| `Shift`+`←`, `Shift`+`→`               | Previous or next page               |
| `Ctrl`+`Shift`+`←`, `Ctrl`+`Shift`+`→` | First or last page                  |

The shortcuts work outside of text fields. Small tables inside a page or dialog do not react to them.

## Problems

- **The search finds nothing**: Enter at least two characters. Results contain only repositories that you may read.
- **An entry is missing in a table**: Clear the filters. A filter stays active until you remove it.
- **More entries could not be loaded**: Loaded entries stay visible. Select **Retry** below the table.
