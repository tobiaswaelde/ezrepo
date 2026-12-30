# Quickstart: Validate the access to the users and provider accounts pages

Prerequisites: `pnpm install`, and the production build of the web application on port 3000. The tests mock the API.

```bash
pnpm --dir apps/web e2e tests/e2e/page-access.spec.ts tests/e2e/command-palette.spec.ts --trace off
pnpm --dir apps/web lint
pnpm --dir apps/web typecheck
```
