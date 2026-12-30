# Quickstart: Validate the validation of string input

Prerequisite: `pnpm install`.

```bash
pnpm --dir apps/api test string-input
pnpm --dir apps/api lint
pnpm --dir apps/api typecheck
```

Against a running API with a valid token, both requests answer 400:

1. `GET /api/v1/issues?search=a&search=b`
2. `POST /api/v1/mcp-tokens` with `{"name": 5}`
