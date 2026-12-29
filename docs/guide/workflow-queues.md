---
title: Workflow runs
description: Browse all workflow runs, current failures, and runs that wait for an approval at the provider.
---

# Workflow runs

**Workflow runs** in the sidebar contains three lists: all runs, runs that need attention, and runs that wait for an
approval.

![All workflow runs](/screenshots/workflow-runs.png)

## Access

Every user sees the runs of the assigned repositories. ezRepo cannot start, rerun, cancel, or approve a run. These actions
stay with the provider.

## All runs

**All runs** contains the stored history. Filter it by repository, provider, status, and duration, or find a run with the
[search](./tables-search#search-and-actions). Group the runs, for example by status, workflow, branch, or event, as described in
[Group entries](./tables-search#group-entries).

Every status is one of queued, running, success, failed, cancelled, skipped, or unknown. Select the link of a run to read
its log at the provider. Some times are missing when the provider does not report them.

ezRepo deletes completed runs after the [retention period](./settings#system-settings).

## Needs attention

**Needs attention** lists workflows whose latest completed run failed. An entry disappears after a successful run, or when
the related pull request is closed or merged. Use this list instead of the history to find failures that still matter.
You can search it by workflow or repository.

## Awaiting approval

**Awaiting approval** lists runs that wait for a person at the provider. Select **Open pull request** to read the context,
or **Approve in provider** to open the page where you can approve the run. The entry disappears when ezRepo learns about
the new state through a [webhook](../provider-webhooks) or the next synchronization.

## Problems

- **A run is missing**: Clear the filters. Then check whether a [workflow filter](../repositories#workflow-filters)
  excludes the workflow and whether the [job](./jobs) of the repository failed.
- **A run appears late**: Without a webhook, ezRepo reads new runs every 30 minutes by default.
- **An approved run stays in the list**: Wait for the next synchronization, or ask an administrator to start the job.
