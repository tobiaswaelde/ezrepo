# ezRepo Constitution

## Core Principles

### I. Read-Only Provider Access (NON-NEGOTIABLE)

ezRepo MUST only read from GitHub, GitLab, Forgejo, and Gitea. No feature may add a provider call that
creates, modifies, dispatches, reruns, cancels, or deletes a provider resource, including webhooks.

Rationale: users connect their repositories on the promise that ezRepo cannot change them.

### II. Authorization in the Query

Repository permissions MUST be enforced in database queries through ability-aware restrictions. DTO field
filtering is a second layer and MUST NOT be the only authorization mechanism. Every page, API call, chart,
and table MUST respect repository-level permissions.

### III. Secrets Stay Secret

Provider tokens and notification-channel credentials MUST be encrypted at rest. Secrets MUST NOT be logged,
serialized, returned from the API, captured in snapshots, or committed.

### IV. Idempotent Background Work

Polling, webhooks, and notification delivery MUST be idempotent. Operations that can be retried MUST be
backed by durable database records.

### V. Tested, Explicit Contracts

Every behavior change MUST add or update focused tests. Public boundaries MUST use explicit DTOs, validation,
and return types, and web API types MUST stay synchronized with the Nest API. Visual changes MUST be verified
in a browser or by a screenshot-based test.

## Project Standards

- `AGENTS.md` holds the binding coding conventions, and `PLAN.md` holds the product architecture. Plans MUST
  follow both and MUST NOT restate them.
- User-visible text MUST be available in English and German.
- Source code, comments, documentation, specifications, and Changesets MUST use American English.

## Development Workflow

- Feature work follows specification, plan, tasks, and implementation. Artifacts live in `specs/<feature>/`.
- Approval of a plan or task list does not authorize creating an issue, implementing, or merging. Each of
  these steps requires its own approval.
- Each completed implementation task MUST pass its relevant checks and be committed separately.
- Changesets are created with the project's Changesets CLI after all tasks of a feature are complete.

## Governance

This constitution applies to every specification and plan. The plan's Constitution Check MUST pass before
research starts and again after design. A violation MUST be justified in the plan and approved by the
maintainer.

Amendments are made through a reviewed pull request. Versions follow semantic versioning: MAJOR for removed or
redefined principles, MINOR for new principles or sections, and PATCH for clarifications.

**Version**: 1.0.0 | **Ratified**: 2026-12-27 | **Last Amended**: 2026-12-27
