# Data Model: Agent with Access to GitHub

This document lists only changes to the [data model of specification 002](../002-work-item-approval/data-model.md).

## Fields

| Model          | Field                     | Type                   | Meaning                                                               |
| -------------- | ------------------------- | ---------------------- | --------------------------------------------------------------------- |
| `WorkItem`     | `branchName`              | existing               | Proposed name after the approval, replaced by the reported one        |
| `WorkItem`     | `branchHeadSha`           | string, nullable       | Last reported commit of the branch                                    |
| `WorkItem`     | `linkedPullRequestNumber` | string, nullable       | Reported pull request, also before its synchronization                |
| `WorkItem`     | `linkedPullRequestId`     | existing               | Set when a synchronized pull request has the reported number          |
| `WorkItem`     | `publishedSection`        | text, nullable         | Section in the description, exactly as GitHub returned it             |
| `WorkItem`     | `publishedSectionAt`      | date, nullable         | Time of the last change of the issue when the runner read the section |
| `WorkItemPlan` | `commentUrl`              | existing, now nullable | Only for plans that were published as a comment                       |

- `branchHeadSha`, `linkedPullRequestNumber`, and `linkedPullRequestId` are removed together with the approval. `publishedSection` stays, because the text stays in the issue.
- `WorkItemTaskErrorCode` and `WorkItemStateReason` get `NO_ACCESS`. An issue in `IN_REVIEW` without any check has the existing reason `CHECKS_MISSING`.
- The migration only adds fields and values. Existing rows need no change.

## Task payload

`PLAN` and `IMPLEMENT` use the same payload. New or changed fields:

| Field               | `PLAN`                                             | `IMPLEMENT`                                     |
| ------------------- | -------------------------------------------------- | ----------------------------------------------- |
| `branchName`        | Proposed name, or the reported one after the first | Reported name                                   |
| `approvedCommitSha` | `null`                                             | Commit of the approved plan                     |
| `expectedHeadSha`   | Last reported commit, or `null` for a new branch   | Last reported commit, or the approved one       |
| `issueBody`         | Approved description without the section           | The same                                        |
| `publishedSection`  | Last reported section, or `null`                   | The same                                        |
| `pullRequestNumber` | `null`                                             | Linked pull request, or `null` before the first |

## Name of the branch

`<number>-<title>`: the approved title in lowercase, letters without accents, and every other sequence of characters replaced by one hyphen, without hyphens at the ends and with at most 100 characters. A title without usable characters becomes `<number>-issue`.

## Recognize the section

```text
<approved description>

<!-- ezrepo:plan:start -->
...
<!-- ezrepo:plan:end -->
```

`splitIssueBody(body, publishedSection)` returns the original text and the section. It separates them only if the description ends with the blank line and exactly `publishedSection`. In every other case, the complete description is the original text.

The synchronization of an issue with an approval works in this order:

1. The original text has the approved fingerprint: nothing changes.
2. An agent task is leased, and the description is the approved text followed by one section with both markers: the evaluation waits for the end of the task.
3. The synchronized state of the issue is older than `publishedSectionAt`: it is ignored.
4. A pull request is linked: only the existing notice is shown.
5. Otherwise the approval expires with `CONTENT_CHANGED`.

When an agent task ends for any reason, ezRepo requests a synchronization of the issue, so that a waiting evaluation takes place.

`fingerprintIssue`, the stored `approvedBody`, the excerpt, and the text in the prompt always use the original text. The inbox shows the plan from `WorkItemPlan` and not the section.

## Status transitions

The states and rules of `work-item-state.ts` stay unchanged. This feature starts to use existing events:

| Event                        | Cause                                                             |
| ---------------------------- | ----------------------------------------------------------------- |
| `PULL_REQUEST_REPORTED`      | A successful `IMPLEMENT` result                                   |
| `LINKED_PULL_REQUEST_MERGED` | The linked pull request was merged into the default branch        |
| `LINKED_PULL_REQUEST_CLOSED` | The linked pull request was closed, or merged into another branch |

| Decision                         | Task                                              |
| -------------------------------- | ------------------------------------------------- |
| `APPROVE`                        | `PLAN`, unchanged                                 |
| `APPROVE_PLAN`                   | `IMPLEMENT` with the implementation prompt        |
| `REQUEST_CHANGES` in `PLANNED`   | `PLAN`, unchanged                                 |
| `REQUEST_CHANGES` in `IN_REVIEW` | `IMPLEMENT` with the prompt for requested changes |
| `RETRY`                          | The kind that belongs to the restored status      |

A task is created only if agent tasks are enabled at the time of the decision. Plans that were approved earlier have no such decision and start nothing.
