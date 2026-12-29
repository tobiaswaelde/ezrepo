---
title: Settings
description: Change your profile, password, language, and display, and set the defaults of the installation.
---

# Settings

**Settings** in the user menu contains your personal settings and, for system administrators, the settings of the whole
installation.

![Personal settings](/screenshots/settings.png)

## Access

| Area               | Who can open it       | Described in                                                                           |
| ------------------ | --------------------- | -------------------------------------------------------------------------------------- |
| **General**        | Every user            | [Profile](#profile) and [Change your password](../authentication#change-your-password) |
| **API tokens**     | Every user            | [API tokens](./api-tokens)                                                             |
| **MCP access**     | Every user            | [MCP access](../mcp#create-an-access-token)                                            |
| **Authentication** | System administrators | [OpenID Connect single sign-on](../authentication#openid-connect-single-sign-on)       |
| **Runners**        | System administrators | [Set up the runner](./package-updates#set-up-the-runner)                               |
| **System**         | System administrators | [System settings](#system-settings) and [Status labels](./automation#status-labels)    |

The book icon in every settings area opens the matching section of this documentation in a new tab. **Help** opens the
[guides](./help) for the pages of ezRepo.

## Profile

Enter your first and last name under **Personal details**. ezRepo then shows your name instead of your username. To change
the username, also enter your current password.

Under **Profile picture**, upload a JPEG, PNG, or WebP image of up to 2 MB, or import it from a public HTTPS address. An
image that is not square can be cropped first. ezRepo stores only a small copy without its metadata. Without a picture,
your initials appear.

If you sign in with [single sign-on](../authentication#openid-connect-single-sign-on), your identity provider manages your
name, username, role, and password. You can still change the picture.

## Language and display

Open the user menu to change these settings. They apply to this browser.

- **Language**: English, German, Spanish, French, Italian, Dutch, Polish, or Portuguese.
- **Theme**: Light, dark, or the setting of your device.

Both are also available as **Actions** in the [search](./tables-search#search-and-actions). The format of dates applies to
all users. A system administrator sets it in the [system settings](#system-settings).

## System settings

These values apply to every user, and to every repository without its own value.

| Setting                           | Effect                                                                                  |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| **Workflow run retention**        | Completed runs are deleted after this many days                                         |
| **Closed issue retention**        | Closed issues are deleted after this many days                                          |
| **Closed pull request retention** | Closed or merged pull requests are deleted after this many days                         |
| **Default date and time format**  | Format of all timestamps. The preview shows an example                                  |
| **Status labels**                 | Names of the labels that a runner sets, see [Status labels](./automation#status-labels) |

Each retention period can be between 1 and 3650 days. Set a different period for one repository on its page. ezRepo
deletes only its own copy and nothing at the provider.

## Problems

- **The profile cannot be saved**: Another user has this username, or the current password is wrong.
- **An area is missing**: It is available only to system administrators.
- **The language changes back**: The browser must allow cookies for ezRepo.
