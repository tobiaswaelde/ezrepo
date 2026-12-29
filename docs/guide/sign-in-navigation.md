---
title: Sign in and navigation
description: Sign in to ezRepo and find your way with the sidebar, the user menu, and the status bar.
---

# Sign in and navigation

This page explains how to sign in and which controls every page of ezRepo shares.

## Access

Every user with an account can sign in. Pages and entries that you may not use do not appear in the navigation, in the
search, or in tables.

## Sign in

Enter your username and password and select **Sign in**. If your installation uses
[single sign-on](../authentication#openid-connect-single-sign-on), you can select the button of your identity provider
instead. In a new installation, **First-run setup** appears once and creates the first system administrator.

![ezRepo sign-in page](/screenshots/sign-in.png)

## Navigate the application

The sidebar has three groups:

| Group              | Pages                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| **Overview**       | Dashboard, inbox, workflow runs, issues, pull requests, package updates, and alerts (managers and system administrators) |
| **Operations**     | Repositories, jobs, and notifications                                                                                    |
| **Administration** | Provider accounts, users, and settings, for system administrators                                                        |

Numbers in the sidebar count entries that wait for you, such as failed workflows or open decisions. **Collapse sidebar**
reduces the sidebar to icons.

The search at the top opens every page and finds repositories, issues, pull requests, and workflow runs. See
[Search and actions](./tables-search#search-and-actions).

## Use the user menu

The user menu at the top right shows your picture and name. It opens your [settings](./settings) and the
[help](./help) with its guides, changes the language and
the color mode, lists the keyboard shortcuts, and signs you out. Signing out does not change any provider account.

## Read the status bar

The bar at the bottom shows the connection to ezRepo and the current synchronization. **Live** means that changes appear
on their own. Select the number of running jobs to open [Jobs](./jobs).

## Version and documentation {#personal-settings-and-version-information}

The end of the sidebar links to this documentation and to the source code. Select the version to read the changelog. When
a newer release exists, a mark appears next to the version. An administrator installs it as described in
[Upgrading](../deployment#upgrading).

## Problems

- **The credentials are rejected**: Check the username. There is no reset by email. An operator can
  [reset the password of a local account](../authentication#reset-a-forgotten-password).
- **Database update missing**: An administrator must finish the update, see
  [Database update missing](../deployment#database-update-missing).
- **Offline** in the status bar: Pages keep their content, but new data does not arrive. See
  [Troubleshooting](../troubleshooting).
