---
title: Tracked repositories
description: Repository identity, rename handling, metadata refresh behavior, and read-only synchronization rules.
---

# Tracked repositories

ezRepo identifies a tracked repository by its provider account and stable provider repository ID. The displayed owner,
namespace, name, and URL are provider-owned metadata and are not editable as free-form local values.

Before every workflow synchronization, ezRepo reads the repository metadata from the provider. Renames and transfers
therefore retain the existing workflow history, filters, memberships, and notification subscriptions.
A system administrator can trigger the same read-only update immediately with **Refresh provider data** in the
repository settings.

ezRepo updates metadata only when the provider returns the same stable repository ID. If the repository was deleted,
became inaccessible, or a different repository now uses the previous path, ezRepo preserves the tracked repository and
its history and reports a synchronization error. Add a recreated repository as a new tracked repository instead of
reassigning the existing record.

## Members and profile pictures

The repository table shows the users with explicit access as a compact avatar group. Up to five members are visible;
the remaining count is summarized when a repository has more members. Member identities are returned only together
with repositories the signed-in user is allowed to read.

In the tab **Members** of a repository, a system administrator selects a user and a repository role:

- **Viewer** reads the repository.
- **Manager** also sees its security alerts, decides in the [inbox](./guide/inbox), and approves
  [package updates](./guide/package-updates). The user also needs the application role **Repository manager**.

Users change their own name and picture in the [settings](./guide/settings#profile).

JPEG, PNG, and WebP sources up to 2 MB can be uploaded or imported from a public HTTPS URL. Non-square sources must be
cropped before they are saved. ezRepo removes image metadata, renders a 256 × 256 WebP, and stores only that normalized
image in PostgreSQL. The original file and remote URL are not retained. Users without a profile picture are represented
by initials derived from their personal name or username.

## Workflow filters

By default, ezRepo reads all workflows of a repository. **Workflow filters** in the tab **General** of the repository limit
them by their name:

- **Allow** reads only workflows whose name matches at least one allowed pattern.
- **Deny** leaves out matching workflows, also when an allowed pattern matches.

Patterns must match the whole name and distinguish between uppercase and lowercase letters. `*` stands for any
characters, so `build-*` matches `build-web`. A changed filter applies from the next synchronization. Runs that ezRepo
already stored stay until their [retention period](./guide/settings#system-settings) ends.
