# Contract: Guides

## API

All routes need a signed-in session and are not available for access tokens.

| Route                             | Access         | Behavior                                                                                   |
| --------------------------------- | -------------- | ------------------------------------------------------------------------------------------ |
| `GET /api/v1/auth/me/guides`      | Signed in      | Returns `autoStart` and the own states with `key`, `version`, and `status`                 |
| `PUT /api/v1/auth/me/guides/:key` | Signed in      | Body `{ version, status }`. Idempotent. Unknown keys return 404, keys of another role also |
| `PATCH /api/v1/auth/me/guides`    | Signed in      | Body `{ autoStart }`                                                                       |
| `DELETE /api/v1/auth/me/guides`   | Signed in      | Deletes all own states, so that guides start again on the next visit                       |
| `GET /api/v1/setup-progress`      | `SYSTEM_ADMIN` | Returns `SetupProgress` from the [data model](../data-model.md#setupprogress)              |

If a request for the state fails, no guide starts by itself. The help window still works.

## Definition

A guide has `key`, `version`, `route`, `title`, `description`, and `steps`. The rule for its page in `util/access.ts` also
decides who can use it. A step has:

| Property        | Meaning                                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| `target`        | Value of `data-guide`, or none for a centered bubble                                                 |
| `text`          | Key of title and description in the locale files                                                     |
| `advance`       | `button` (default), `click` on the target, or `condition` for a step that only an action finishes    |
| `completedBy`   | Part of the setup progress that finishes the step. Finished steps are left out                       |
| `route`         | Page of a step in a workflow. The guide opens it                                                     |
| `inDialog`      | The target is a dialog. If it closes without a result, the guide goes back to the step that opens it |
| `fallback`      | `center` (default) or `skip` if the target is missing after 3 seconds                                |
| `part`          | Optional part of a table: `header`, or `row` for the first entry                                     |
| `access`        | Lowest role that sees the step. Everyone with access to the page by default                          |
| `docs`          | Optional key of the documentation links                                                              |
| `nextLabel`     | Optional text of the button that continues                                                           |
| `lastStepLabel` | Optional second button that goes to the last step, for example "Continue without webhook"            |
| `problems`      | Optional help that appears after 60 seconds                                                          |
| `links`         | Optional pages to continue with                                                                      |

A guide with `isWorkflow` leads across several pages. It pauses without a result when the user leaves the page of its
current step, and continues from the help window or the settings.

## Setup guide `setup`

Access: `SYSTEM_ADMIN`. Starts by itself after sign-in if no enabled repository exists and there is no state.

| Step | Page or dialog                  | User action                                     | Continues when                           |
| ---- | ------------------------------- | ----------------------------------------------- | ---------------------------------------- |
| 1    | Welcome                         | Start, or skip                                  | Start selected                           |
| 2    | `/admin/providers`              | Select "Add provider account"                   | Dialog open                              |
| 3    | Dialog for the provider account | Enter the access and save                       | `providerAccount`                        |
| 4    | `/repositories`                 | Select "Add repository"                         | Dialog open                              |
| 5    | Dialog for the repository       | Choose account and repository, save             | `repository`                             |
| 6    | Repository details, webhook     | Create the secret, copy address and secret      | `webhookConfigured`                      |
| 7    | Provider in a new tab           | Create the webhook with the linked instructions | Confirmed, or "Continue without webhook" |
| 8    | Repository details, webhook     | Wait for the first delivery                     | `webhookReceived`, or confirmed          |
| 9    | Dashboard                       | Finish. Offers to add members and notifications | Finished                                 |

- Completed steps are skipped, so the guide always continues at the first open step.
- Step 8 checks the progress every 5 seconds while the page is visible. It explains typical problems after 60 seconds.
- Step 6 says that the provider must reach the public address of ezRepo.
- The guide never reads or stores the content of the fields.

## Page guides

At most 5 steps each. Access is the rule of the page.

| Key                                                                                                                 | Route                                      | Needs an entry |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | -------------- |
| `dashboard` (includes navigation, search, and help)                                                                 | `/`                                        | No             |
| `inbox`                                                                                                             | `/inbox`                                   | No             |
| `workflow-runs`                                                                                                     | `/workflow-runs`                           | No             |
| `awaiting-approval`                                                                                                 | `/workflows/awaiting-approval`             | No             |
| `needs-attention`                                                                                                   | `/workflow-runs/needs-attention`           | No             |
| `repositories`                                                                                                      | `/repositories`                            | No             |
| `repository-details`                                                                                                | `/repositories/:id`                        | Yes            |
| `jobs`                                                                                                              | `/jobs`                                    | No             |
| `issues`, `pull-requests`                                                                                           | `/issues`, `/pull-requests`                | No             |
| `package-updates`                                                                                                   | `/updates`                                 | No             |
| `update-request`                                                                                                    | `/updates/:id`                             | Yes            |
| `alerts-dependencies`, `alerts-code`, `alerts-secrets`                                                              | `/alerts/*`                                | No             |
| `notifications`, `notification-history`                                                                             | `/notifications`, `/notifications/history` | No             |
| `providers`, `users`                                                                                                | `/admin/providers`, `/admin/users`         | No             |
| `settings`, `settings-api-tokens`, `settings-mcp`, `settings-authentication`, `settings-runners`, `settings-system` | `/admin/settings/*`                        | No             |

## Presentation

- The page is dimmed. The target stays bright and usable, with a soft ring in the primary color. Bubble and highlight move smoothly. With reduced motion, they change without movement.
- The bubble shows title, text, progress such as "2 of 4", an optional documentation link, "Back", "Next", and "Skip". Escape skips.
- The first automatic guide also has the option "Do not show guides automatically".
- Focus moves to the bubble and returns to the element that had it. Title and text are announced. For steps with an action, Tab reaches bubble and target.
- The target is scrolled into view. The bubble never covers it. Below 640 pixels, or beside a target that
  needs the whole height, the bubble is a sheet at the lower edge.
- A click on the dimmed area does nothing, so that no progress is lost by accident.

## Help window

- Opens from the user menu, the search, and the settings.
- The first entry is the setup guide with its progress. Page guides follow in the order of the navigation.
- Each entry shows title, short description, and one status: new, finished, skipped, or updated.
- Selecting an entry closes the window, opens the page, waits for its data, and plays the guide. For pages that need an entry, the first accessible one is opened.
- The footer contains the switch for the automatic start, "Show all guides again", and the documentation link.
