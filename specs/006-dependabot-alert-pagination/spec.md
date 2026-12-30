# Feature Specification: Synchronize Repositories with Dependabot Alerts

**Feature Branch**: `claude/festive-dijkstra-276opu`

**Created**: 2026-12-30

**Status**: Draft

**Input**: [Issue #309](https://github.com/tobiaswaelde/ezrepo/issues/309): "Synchronization fails when Dependabot alerts are turned on"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Synchronize a repository with Dependabot alerts (Priority: P1)

A user turns on Dependabot alerts for a tracked GitHub repository. The next synchronization succeeds and shows all alerts and new workflow runs.

**Why this priority**: Without it, such a repository is not synchronized at all.

**Independent Test**: Synchronize a repository with Dependabot alerts against a server that rejects the `page` parameter for them.

**Acceptance Scenarios**:

1. **Given** a repository with Dependabot alerts, **When** it is synchronized, **Then** the alerts of all three types are stored and the synchronization succeeds.
2. **Given** a repository with more than 100 Dependabot alerts, **When** it is synchronized, **Then** every alert is stored exactly once.
3. **Given** a repository without Dependabot alerts, **When** it is synchronized, **Then** the synchronization succeeds with an empty list.

### User Story 2 - Keep other data current when one alert type is rejected (Priority: P2)

GitHub rejects the request for one alert type. The other alert types, workflow runs, and change requests are still synchronized, and the user sees which type is missing.

**Why this priority**: It limits the damage of the next error of this kind. The reported error is already fixed by the first story.

**Independent Test**: Let the server reject one alert type and synchronize the repository.

**Acceptance Scenarios**:

1. **Given** GitHub permanently rejects one alert type, **When** the repository is synchronized, **Then** the other types and the workflow runs are stored, and the synchronization ends with a warning that names the type.
2. **Given** a rejected alert type with alerts from an earlier synchronization, **When** the repository is synchronized, **Then** these alerts stay unchanged and no notification is sent.
3. **Given** the access token is invalid, a rate limit is reached, or GitHub is temporarily unavailable, **When** the repository is synchronized, **Then** the synchronization fails or is retried as before.

### Edge Cases

- A full last page without a following page ends the reading without another request.
- A later page is rejected: the type is unavailable, and no incomplete list is stored as complete.
- The link to the next page names another host: the access token is only sent to the configured GitHub instance.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The system MUST read all Dependabot alerts with the pagination that GitHub supports for them.
- **FR-002**: Reading code scanning and secret scanning alerts MUST NOT change.
- **FR-003**: A permanent rejection of one alert type MUST mark only this type as unavailable.
- **FR-004**: Invalid credentials, rate limits, and temporary errors MUST keep their existing failure and retry behavior.
- **FR-005**: The access token MUST only be sent to the configured GitHub instance.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A repository with Dependabot alerts turned on synchronizes without an error or a warning.
- **SC-002**: All alerts are stored, also with more than 100 alerts.
- **SC-003**: When one alert type is rejected, the two other types and all new workflow runs are stored.

## Assumptions

- The existing warning state for unavailable alert types is sufficient. No new text or view is needed.
- Affected repositories recover with their next synchronization. No data migration is needed.
