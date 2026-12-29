# Contract: Search and Navbar

## Trigger

- One button in the navbar with a search icon, the text "Search", and the shortcut for the operating system. Icon only below 640 pixels.
- Opens with a click, Ctrl+K, Cmd+K, or `/`. Shortcuts do nothing while another dialog is open. `/` also does nothing in an input.
- `?` still opens the list of shortcuts.

## Results

| Order | Group             | Source                                                 | Without input | Maximum |
| ----- | ----------------- | ------------------------------------------------------ | ------------- | ------- |
| 1     | Navigation        | Navigation entries of the user                         | Yes           | All     |
| 2     | Actions           | See below                                              | Yes           | All     |
| 3     | Repositories      | `repositories` with `search`                           | No            | 5       |
| 4     | Issues            | `issues` with `search`                                 | No            | 5       |
| 5     | Pull requests     | `pull-requests` with `search`                          | No            | 5       |
| 6     | Workflow runs     | `workflow-runs` with `search`                          | No            | 5       |
| 7     | Provider accounts | `provider-accounts` with `search`, administrators only | No            | 5       |

- Requests start with 2 characters, 250 milliseconds after the last input. Outdated requests are aborted.
- For input of the form `#123` or `123`, one digit is enough. The groups of issues and pull requests move to the top, exact numbers first.
- Issues and pull requests show number, title, repository, and state. They open the detail page in ezRepo.
- Repositories open `/repositories/<id>`.
- A failed group shows one line with its name and a retry. Other groups stay.

## Actions

Add repository, add provider account, add notification channel, change color mode, change language, open help, start the setup guide, open the documentation, show shortcuts, and sign out. Each action uses the same access rule as its button on the page. Dialogs open through a query parameter on their page, so that links work too.

## User menu

- The button shows the profile picture and the full name, nothing else. Without a full name, it shows the username. Long names are cut off, and the full text is available as title.
- The menu contains the account entry, settings, help, and sign out. Existing entries stay.
