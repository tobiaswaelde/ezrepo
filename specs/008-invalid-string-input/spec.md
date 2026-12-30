# Feature Specification: Reject Non-String Search and Name Values

**Feature Branch**: `290-api-answers-non-string-search-and-name-values-with-500-instead-of-400`

**Created**: 2026-12-30

**Status**: Approved

**Input**: [Issue #290](https://github.com/tobiaswaelde/ezrepo/issues/290): "API answers non-string search and name values with 500 instead of 400"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Get a useful answer to an invalid request (Priority: P1)

A caller sends a search term or a token name that is not a string. The API rejects the request and names the invalid field instead of reporting an internal error.

**Why this priority**: It is the only change of this feature.

**Independent Test**: Send each affected field as a list, a number, and an object.

**Acceptance Scenarios**:

1. **Given** a list request, **When** the search term is repeated, **Then** the answer is 400 and names `search`.
2. **Given** a request for a new MCP token, **When** the name is a number, **Then** the answer is 400 and names `name`.
3. **Given** a valid term or name with surrounding spaces, **When** it is sent, **Then** it is trimmed and accepted as before.

### Edge Cases

- `null` as a token name is rejected. `null` as an optional search term is treated as omitted, as for other optional fields.
- A name that contains only spaces is rejected, because it is empty after trimming.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The API MUST answer 400 with a validation message when `search` or `name` is not a string.
- **FR-002**: Strings MUST still be trimmed before their length is checked.
- **FR-003**: The fix MUST cover all resources that are listed in the issue.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: No affected field answers a non-string value with 500.
- **SC-002**: Valid requests return the same results as before.

## Assumptions

- Rejecting a repeated search term is intended. Combining several terms is not in scope.
