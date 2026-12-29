---
title: Dashboard
description: Read workflow health, open work, alerts, and the latest runs on the ezRepo dashboard.
---

# Dashboard

The dashboard summarizes the state of all repositories that you can see.

![ezRepo dashboard](/screenshots/dashboard.png)

## Access

Every user can open the dashboard. The numbers cover only your repositories, so two users can see different values.
**Open security alerts** appears for managers and system administrators.

## Read the summary

- The first row shows the success rate, failing workflows, runs that wait for approval, the median and total runtime, and
  active runs.
- **Work overview** counts open and stale issues, open pull requests, and pull requests that wait for a workflow approval.
- **Open security alerts** counts findings for dependencies, code, and secrets.
- **Success and errors** and **Status distribution** show completed runs over time.
- **Latest runs** lists the newest runs with a link to the provider.

Choose **Last 7 days**, **Last 30 days**, or **Last 90 days** for the success rate, the runtime, and the charts. The other
numbers always show the current state.

## Investigate a result

1. Select **Failing now** to open the list [Needs attention](./workflow-queues#needs-attention).
2. Select **Awaiting approval** to open runs that need a person to continue. This is not a failure.
3. Select a number in **Work overview** to open the matching issues or pull requests.
4. Use **Open in provider** when you need the log of a run.

## Problems

- **Could not load** at the top names the missing part. The other parts stay visible. Select **Try again**.
- **Not available** in a card marks the part whose data could not be loaded.
- **Empty charts** mean that no completed run exists in the selected period.
