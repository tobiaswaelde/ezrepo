# Quickstart: Validate the accessible name of the OIDC switch

Prerequisites: `pnpm install`, and the production build of the web application on port 3000. The tests mock the API.

```bash
pnpm --dir apps/web e2e tests/e2e/oidc.spec.ts tests/e2e/guides.spec.ts --trace off
pnpm --dir apps/web lint
pnpm --dir apps/web typecheck
```
