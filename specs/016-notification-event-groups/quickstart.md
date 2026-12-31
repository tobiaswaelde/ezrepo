# Quickstart: Validate the groups of notification events

Prerequisites: `pnpm install` and a running web application (`pnpm --dir apps/web dev`). The browser tests mock the API.

```bash
pnpm --dir apps/web test
pnpm --dir apps/web e2e tests/e2e/notifications.spec.ts --trace off
pnpm --dir apps/web lint
pnpm --dir apps/web typecheck
pnpm docs:check
```

Expected: a group can be selected, cleared, and shown as mixed with mouse and keyboard, and the saved request contains exactly the selected events with their filters. Check screenshots of the dialog in light and dark mode at 1280 and 360 pixels.
