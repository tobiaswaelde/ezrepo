# Quickstart: Validate approvals from the table and clicks on rows

Prerequisites: `pnpm install`, PostgreSQL for the API tests, and a running web application. The browser tests mock the API.

```bash
pnpm --dir apps/api test src/modules/package-updates src/modules/update-requests
pnpm --dir apps/web test
pnpm --dir apps/web e2e tests/e2e/update-requests.spec.ts tests/e2e/updates.spec.ts tests/e2e/row-links.spec.ts --trace off
pnpm --dir apps/web e2e --trace off
pnpm docs:check
```

Expected:

- A selection of two repositories with one major update creates three requests, and the table stays open.
- With one rejected request, its updates stay selected and the dialog shows the error.
- The state in a row changes without a reload.
- A click, a click with Ctrl, and a middle click on a row open the item in the same or in a new tab.

Check screenshots of the table with a selection and of the dialog in light and dark mode at 1280 and 360 pixels.
