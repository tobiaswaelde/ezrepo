---
title: Issues and pull requests
description: Browse the issues and pull requests of your repositories with their labels, people, and workflow status.
---

# Issues and pull requests

**Issues** and **Pull requests** collect the entries of all your repositories. To decide on new entries, use the
[inbox](./inbox).

![Pull requests grouped by repository](/screenshots/pull-requests.png)

## Access

Every user sees the entries of the assigned repositories. ezRepo only reads them. To comment, assign, label, close, or
merge, open the entry at the provider.

## Find an entry

Search by title or number, such as `264` or `#264`. Filter by labels and the date of the last change next to the search,
and by state, repository, provider, author, and assignee in the filters of the table. If you select several labels, an
entry must have all of them. Group the list, for example by repository, author, or milestone, as described in
[Group entries](./tables-search#group-entries).

Select an entry to read its description, labels, and people. The first synchronization reads all open entries and those
that were closed in the last 90 days.

## Issues

The numbers above the list show open issues, issues changed in the last 7 days, open issues with an assignee, and issues
without a change for 30 days.

## Pull requests and merge requests

The numbers above the list show open pull requests, drafts, failed workflows, and runs that wait for approval. For GitLab,
ezRepo uses the term merge request.

An entry also shows its branches and its workflow status. The status combines the newest run of each workflow: a failure
comes first, then running and waiting runs, and success only when nothing else is left. **Workflow approval required**
refers to a run that waits at the provider, not to a code review.

## Synchronization

A [webhook](../provider-webhooks) starts the synchronization shortly after a change. Without one, ezRepo looks for changes
every 30 minutes by default. Descriptions are shown as formatted text without scripts or unsafe markup.

## Problems

- **An entry is missing**: Clear the filters. Then check that the repository is enabled and that you are a member.
- **An entry is outdated**: Check the [job](./jobs) of the repository.
- **Comments, attachments, and code changes are missing**: ezRepo does not store them. The [inbox](./inbox) reads the
  comments of an entry when you open it.
