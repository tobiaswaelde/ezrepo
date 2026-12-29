---
title: Security alerts
description: Review findings for dependencies, code, and secrets in the repositories that you manage.
---

# Security alerts

**Alerts** collects the security findings that your providers report. The three lists are **Dependencies**, **Code
scanning**, and **Secrets**.

![Dependency alerts](/screenshots/alerts.png)

## Access

System administrators see the alerts of all repositories. Repository managers see those of the repositories in which they
have the repository role **Manager**. Viewers have no access.

## Review alerts

Filter by state, severity, repository, or provider, or [group the list](./tables-search#group-entries), for example by
severity or package. Select an alert to read the affected package or file and the version that fixes it. Select **Open in
provider** to fix or dismiss the alert. ezRepo cannot change it.

[Package updates](./package-updates) shows which available versions fix an open alert.

## Supported providers

| Provider       | Alerts                                                                                  |
| -------------- | --------------------------------------------------------------------------------------- |
| GitHub         | Dependencies, code scanning, and secrets                                                |
| GitLab         | Dependency scanning, SAST, and secret detection, depending on the license of the server |
| Forgejo, Gitea | Not supported                                                                           |

ezRepo stores only safe details such as the severity, the rule, and the file. It never stores the value of a found secret.

## Notifications

The first synchronization of a repository sends no messages. Afterward, [notification channels](../notifications) can
report alerts that are opened or resolved.

## Problems

- **Unavailable data**: At least one repository does not provide this kind of alert. All other data stays available.
- **No alerts of an older GitHub account**: Accounts that were connected with OAuth before this feature need a new sign-in
  with the scope `security_events`. See [Read scopes](../provider-oauth#read-scopes).
