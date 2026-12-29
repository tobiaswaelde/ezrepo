---
title: Repository synchronization jobs
description: Follow the synchronization of your repositories and start it again after a failure.
---

# Repository synchronization jobs

**Jobs** shows how ezRepo reads the data of every enabled repository.

![Repository synchronization jobs](/screenshots/jobs.png)

## Access

Every user sees the jobs of the assigned repositories. Only system administrators can start them.

## Read job state

| State       | Meaning                                                       |
| ----------- | ------------------------------------------------------------- |
| **Idle**    | Nothing is planned                                            |
| **Pending** | The job waits for its time or for a free worker               |
| **Running** | ezRepo reads data. The table shows the phase and the progress |
| **Failed**  | The last attempt failed. The table shows the reason           |
| **Warning** | Everything was read except for some kinds of security alerts  |

**Scopes** names what the job reads: workflows, issues, pull requests, or alerts. A job can wait because ezRepo combines
several webhook deliveries, pauses after a failure, or follows the rate limit of the provider. Reloading the page does not
make it start earlier.

## Start or retry synchronization

Select **Run all** to start all jobs that do not run or wait. Select **Run** or **Retry** in a row to start one job. A job
only reads from the provider and never changes anything there.

A successful job returns to **Idle**. ezRepo keeps no history of successful jobs. A failed job stays visible until the next
attempt.

## Problems

| Message                                    | What to do                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| The provider rejected the credentials      | Connect the [provider account](./administration#provider-accounts) again with a new token |
| Required read permissions are missing      | Compare the token with the [read scopes](../provider-oauth#read-scopes)                   |
| The provider could not be reached          | Check the base URL and the network of the server                                          |
| The rate limit of the provider was reached | Wait. ezRepo continues on its own                                                         |
