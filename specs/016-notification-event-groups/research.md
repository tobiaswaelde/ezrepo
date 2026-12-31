# Research: Groups for the Events of a Notification Channel

## R1: Where the groups are defined

- **Decision**: One typed constant in `apps/web/app/util/notification-event-groups.ts` lists the events of each group. The dialog derives its list of events from it.
- **Rationale**: There is only one list, so no event can be missing in one of two places. A type check fails when a new event type has no group.
- **Alternatives considered**: Derive the group from the prefix of the name: `UPDATE_*` and `PACKAGE_UPDATE_*` share a group, and a new prefix would fail only at runtime.

## R2: Checkbox of a group

- **Decision**: `UCheckbox` with `indeterminate` as the model value. It already announces `mixed`, and the space key works.
- **Rationale**: The table for selecting repositories and the approval of updates use the same component for the same purpose.
- **Finding**: Changing the mixed state selects everything, which matches the requirement.

## R3: Name and structure for screen readers

- **Decision**: Each group is an element with `role="group"` that is named by the label of its checkbox.
- **Rationale**: A screen reader then announces the area for each event.

## R4: Filters

- **Decision**: Group changes set only `selected`. The state of each event keeps its filters, as it does today.
- **Finding**: Only selected events are sent to the API, so kept filters of cleared events are never saved.

## R5: Component

- **Decision**: The section with the events moves to `channel-events.vue`.
- **Rationale**: `channel-dialog.vue` already has more than 500 lines, and the conventions ask for named components for independent sections.
