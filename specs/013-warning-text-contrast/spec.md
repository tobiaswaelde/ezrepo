# Feature Specification: Readable Warning Text in Light Mode

**Feature Branch**: `307-warning-text-has-too-little-contrast-in-light-mode`

**Created**: 2026-12-30

**Status**: Approved

**Input**: [Issue #307](https://github.com/tobiaswaelde/ezrepo/issues/307): "Warning text has too little contrast in light mode"

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Read warnings in light mode (Priority: P1)

A user reads warning alerts, badges, and hints in light mode without effort. They still look like warnings.

**Why this priority**: It covers all places that the issue names.

**Independent Test**: Measure the contrast of warning texts and icons on pages with alerts, badges, buttons, and hints.

**Acceptance Scenarios**:

1. **Given** light mode, **When** a page shows a warning alert, **Then** its title and description reach a contrast of at least 4.5:1 and its icon of at least 3:1.
2. **Given** light mode, **When** a page shows a warning badge, a warning button, or a hint in the warning color, **Then** its text reaches at least 4.5:1.
3. **Given** dark mode, **When** a page shows a warning, **Then** it looks the same as before.
4. **Given** light mode, **When** an alert shows an error next to a warning, **Then** both differ in color and icon.

### User Story 2 - Read the notice about missing provider accounts (Priority: P2)

An administrator opens the dialog for adding repositories without an enabled provider account and can read the notice.

**Why this priority**: This alert is the only one with a solid yellow background, so the first story does not reach it.

**Independent Test**: Open the dialog without an enabled provider account in light mode.

**Acceptance Scenarios**:

1. **Given** no enabled provider account, **When** an administrator opens the dialog, **Then** the notice looks like the other warnings and reaches 4.5:1 in light mode.

### Edge Cases

- Descriptions of alerts are slightly transparent. The measured contrast includes this.
- Bars, dots, borders, and charts keep the bright yellow, because they contain no text.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Titles, descriptions, and other texts in the warning color MUST reach a contrast of at least 4.5:1 in light mode.
- **FR-002**: Icons of warnings MUST reach at least 3:1 in light mode.
- **FR-003**: The color MUST be defined in one place and not in each component.
- **FR-004**: Dark mode MUST NOT change, except for the notice in the dialog for adding repositories.
- **FR-005**: An automated test MUST measure the contrast of the rendered page.
- **FR-006**: All warning alerts MUST use the same style.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: All measured warning texts reach at least 4.5:1 and all icons at least 3:1 in both modes.

## Assumptions

- Texts in the other colors (error, info, primary, success) have the same problem to a smaller extent. They also color links, buttons, and focus states, so they need their own decision and are not changed here.
