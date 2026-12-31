# Quickstart: Validate the hint about the operating system

Prerequisites: `pnpm install`, PostgreSQL for the API tests, and a running web application. The browser tests mock the API.

```bash
pnpm --dir apps/api test src/modules/notifications
pnpm --dir apps/web test
pnpm --dir apps/web e2e tests/e2e/browser-push.spec.ts tests/e2e/notifications.spec.ts --trace off
pnpm docs:check
```

Expected: a test with only expired subscriptions stores the specific final error, and the application shows the reason with the hint in English and German.

On a real Mac: forbid notifications of the browser in the system settings, enable the device, and send two tests. The second one shows the hint.
