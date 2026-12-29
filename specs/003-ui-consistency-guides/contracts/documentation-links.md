# Contract: Documentation Links

`apps/web/app/util/docs-links.ts` is the only place with links to the documentation. `pnpm docs:check` fails if a page or section is missing.

## Settings and administration

| Area                          | Page in `docs/`            | Section                             |
| ----------------------------- | -------------------------- | ----------------------------------- |
| Profile and picture           | `guide/settings.md` (new)  | Profile                             |
| Password                      | `authentication.md`        | Change your password                |
| Language, time, and theme     | `guide/settings.md` (new)  | Language and display                |
| Browser notifications         | `notifications.md`         | Browser push                        |
| Guides                        | `guide/help.md` (new)      | Guides                              |
| Personal MCP tokens           | `mcp.md`                   | Create an access token              |
| MCP administration            | `mcp.md`                   | Token administration                |
| Single sign-on                | `authentication.md`        | OpenID Connect single sign-on       |
| Runners                       | `guide/package-updates.md` | Set up the runner                   |
| System settings and retention | `guide/settings.md` (new)  | System settings                     |
| Provider accounts             | `guide/administration.md`  | Provider accounts                   |
| Provider OAuth                | `provider-oauth.md`        | Register OAuth applications         |
| Users and roles               | `guide/administration.md`  | Users, roles, and repository access |
| Notification channels         | `notifications.md`         | Delivery and digests                |
| Repository: members           | `repositories.md`          | Members and profile pictures        |
| Repository: webhook           | `provider-webhooks.md`     | Configure a repository webhook      |
| Repository: workflow filters  | `repositories.md`          | Workflow filters (new)              |
| Repository: package updates   | `guide/package-updates.md` | Prepare the repository              |
| Repository: AI repair         | `guide/package-updates.md` | Allow an AI repair                  |
| Missing database update       | `deployment.md`            | Database update missing (new)       |

T027 checks this table against the settings pages. An area that is missing here is added, an area that does not exist is removed.

## Link

- One component `common/docs-link.vue`: a small icon button in the header of the card with a tooltip and the accessible name "Open documentation for <area> (new tab)".
- `target="_blank"` with `rel="noopener"`. No user data in the address.

## Structure of the documentation

1. **Get started**: Before you begin, deployment, first repository with webhook
2. **Use ezRepo**: One page per area of the navigation, plus tables, search, and help
3. **Administer ezRepo**: Accounts, users, sign-in, notifications, runners, retention
4. **Reference**: Webhooks per provider, OAuth, MCP, localization, troubleshooting

Existing addresses stay valid. Every user page has the same order: purpose, access, tasks, and problems.
