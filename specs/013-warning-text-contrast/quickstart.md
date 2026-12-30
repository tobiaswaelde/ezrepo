# Quickstart: Validate the contrast of warning text

Prerequisites: `pnpm install`, and the production build of the web application on port 3000. The tests mock the API.

```bash
pnpm --dir apps/web e2e tests/e2e/warning-contrast.spec.ts tests/e2e/inbox-details.spec.ts --trace off
pnpm --dir apps/web lint
pnpm --dir apps/web typecheck
```

Then check the screenshots of the test in light and dark mode: the warnings are readable, still yellow, and differ from errors.
