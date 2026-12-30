# Research: Protect the Users and Provider Accounts Pages

## R1: Cause

- **Finding**: `app/util/access.ts` already lists both pages as restricted, and the navigation follows it. The pages themselves lack the middleware.
- **Decision**: Set `middleware: 'admin'`, as on `/admin/settings/runners`.
- **Rationale**: It is the convention of the project and needs one word per page.
- **Alternatives considered**: A global middleware that uses `getPageAccess`: it would prevent this error for new pages, but it replaces a working convention on ten pages. The new test covers the same risk, because it reads the pages from the list.
