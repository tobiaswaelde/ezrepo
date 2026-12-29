# Contract: Documentation Links

`apps/web/app/util/docs-links.ts` is the only place with links to the documentation. `pnpm docs:check` fails if a page or section is missing.

## Settings and administration

| Area                              | Page in `docs/`                       | Section                             |
| --------------------------------- | ------------------------------------- | ----------------------------------- |
| Profile and picture               | `guide/settings.md` (new)             | Profile                             |
| Password                          | `authentication.md`                   | Change your password                |
| Browser notifications             | `notifications.md`                    | Browser push                        |
| Guides (with T037)                | `guide/help.md` (new)                 | Guides                              |
| API tokens                        | `guide/api-tokens.md`                 | Create a token                      |
| Personal MCP tokens               | `mcp.md`                              | Create an access token              |
| MCP administration                | `mcp.md`                              | Token administration                |
| Single sign-on                    | `authentication.md`                   | OpenID Connect single sign-on       |
| Runners                           | `guide/package-updates.md`            | Set up the runner                   |
| System settings and retention     | `guide/settings.md` (new)             | System settings                     |
| Status labels                     | `guide/automation.md`                 | Status labels                       |
| Provider accounts                 | `guide/administration.md`             | Provider accounts                   |
| Provider OAuth                    | `provider-oauth.md`                   | Register OAuth applications         |
| Users and roles                   | `guide/administration.md`             | Users, roles, and repository access |
| Notification channels             | `notifications.md`                    | Delivery and digests                |
| Repository: general and retention | `guide/repositories-notifications.md` | Configure repositories              |
| Repository: members               | `repositories.md`                     | Members and profile pictures        |
| Repository: webhook               | `provider-webhooks.md`                | Configure a repository webhook      |
| Repository: workflow filters      | `repositories.md`                     | Workflow filters (new)              |
| Repository: package updates       | `guide/package-updates.md`            | Prepare the repository              |
| Repository: AI repair             | `guide/package-updates.md`            | Allow an AI repair                  |
| Repository: automation            | `guide/automation.md`                 | How it works                        |
| Missing database update           | `deployment.md`                       | Database update missing (new)       |

T027 checked this table against the settings pages. It added API tokens, status labels, the general settings of a repository, and its automation. It removed language, time, and theme: the user menu contains language and theme, which have no settings card, and the time format belongs to the system settings. `guide/settings.md` describes all three.

## Link

- One component `common/docs-link.vue`: a small icon button in the header of the card, the toolbar of the page, or the footer of the dialog with a tooltip and the accessible name "Open documentation for <area> (new tab)".
- `target="_blank"` with `rel="noopener"`. No user data in the address.

## Structure of the documentation

1. **Get started**: Before you begin, deployment, first repository with webhook
2. **Use ezRepo**: One page per area of the navigation, plus tables, search, and help
3. **Administer ezRepo**: Accounts, users, sign-in, notifications, runners, retention
4. **Reference**: Webhooks per provider, OAuth, MCP, localization, troubleshooting

Existing addresses stay valid. Every user page has the same order: purpose, access, tasks, and problems.
