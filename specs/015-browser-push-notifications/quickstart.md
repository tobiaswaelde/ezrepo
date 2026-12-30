# Quickstart: Validate working browser push notifications

Prerequisites: `pnpm install`, PostgreSQL for the API tests, and the production build of the web application.

```bash
pnpm --dir apps/api test src/modules/notifications
pnpm --dir apps/web e2e tests/e2e/browser-push.spec.ts tests/e2e/notifications.spec.ts --trace off
pnpm --dir apps/web build
pnpm --dir apps/web exec playwright test --config playwright.pwa.config.ts
pnpm docs:check
```

In a real installation with HTTPS and VAPID keys: enable the device, send a test from the channel list, and click the notification. Then change the keys, recreate the API container, and enable the device again.
