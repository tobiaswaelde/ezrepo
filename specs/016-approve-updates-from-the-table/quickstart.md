# Quickstart: Validate the approval from the table

Prerequisites: `pnpm install`, a PostgreSQL database for the API tests, and the production build of the web application on port 3000. The browser tests mock the API.

```bash
pnpm --dir apps/api test package-updates update-requests
pnpm --dir apps/web e2e tests/e2e/update-requests.spec.ts tests/e2e/updates.spec.ts tests/e2e/row-links.spec.ts --trace off
pnpm --dir apps/web test
pnpm lint
pnpm typecheck
pnpm format:check
pnpm docs:check
```

With a real API and a runner: select a patch update and a major update, approve them together, and stay in the table. Two pull requests appear, the rows change their state without a reload, and the major update waits for the confirmation of its merge.
