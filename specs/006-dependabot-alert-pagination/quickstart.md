# Quickstart: Validate the Synchronization

Prerequisite: `pnpm install`.

```bash
pnpm --dir apps/api test github-actions.adapter
pnpm --dir apps/api test src/modules/providers
pnpm --dir apps/api lint
pnpm --dir apps/api typecheck
```

With a real account, which the automated tests do not cover:

1. Turn on Dependabot alerts for a tracked GitHub repository and synchronize it.
2. The synchronization succeeds, the alerts are listed, and the provider account shows no error.
