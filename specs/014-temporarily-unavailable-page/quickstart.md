# Quickstart: Validate the page for a temporarily unavailable API

Prerequisites: `pnpm install`, and the production build of the web application on port 3000. The tests mock the API.

```bash
pnpm --dir apps/web e2e tests/e2e/unavailable.spec.ts tests/e2e/database-update.spec.ts tests/e2e/auth-setup.spec.ts --trace off
pnpm --dir apps/web lint
pnpm --dir apps/web typecheck
pnpm --dir apps/web test
pnpm docs:check
```

With the real API: sign in, send more than 120 requests to `/api/v1/auth/me` within a minute, and open `/repositories`. The message appears, the address stays, and after one minute trying again opens the page.
