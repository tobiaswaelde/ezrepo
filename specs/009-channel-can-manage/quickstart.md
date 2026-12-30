# Quickstart: Validate the canManage value of changed notification channels

Prerequisite: `pnpm install`.

```bash
pnpm --dir apps/api test src/modules/notifications
pnpm --dir apps/api lint
pnpm --dir apps/api typecheck
```

The integration tests in this folder need the test database from `.github/workflows/test.yml`.
