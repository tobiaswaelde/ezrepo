# Feature Specification: Accessible Name for the OIDC Switch

**Feature Branch**: `293-oidc-switch-in-the-authentication-settings-has-no-accessible-name`

**Created**: 2026-12-30

**Status**: Approved

**Input**: [Issue #293](https://github.com/tobiaswaelde/ezrepo/issues/293): "OIDC switch in the authentication settings has no accessible name"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Understand the switch with a screen reader (Priority: P1)

An administrator who uses a screen reader reaches the switch and hears what it turns on and what the effect is.

**Why this priority**: It is the only change of this feature.

**Independent Test**: Read the name and the description of the switch from the accessibility tree.

**Acceptance Scenarios**:

1. **Given** the authentication settings, **When** a screen reader reaches the switch, **Then** it announces "Enable OIDC sign-in" and the help text.
2. **Given** the authentication settings, **When** the user selects the text of the label, **Then** the switch changes.
3. **Given** any supported language, **When** the page opens, **Then** the name and the description use this language.

### Edge Cases

- While the settings are saved, the switch is disabled and keeps its name.
- On narrow screens, a long text wraps and the switch stays visible.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The switch MUST have the visible label as its accessible name.
- **FR-002**: The help text MUST be the accessible description of the switch.
- **FR-003**: The position of the switch and the texts MUST NOT change.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Every switch in the application has an accessible name.

## Assumptions

- The other switches already have a label. This was checked in the source code.
