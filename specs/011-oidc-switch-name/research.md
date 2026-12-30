# Research: Accessible Name for the OIDC Switch

## R1: Connection of the texts

- **Finding**: `USwitch` has the properties `label` and `description`, but it only connects the label. `UFormField` sets `aria-describedby` for the description too, and a click on its label reaches the switch.
- **Decision**: Use `UFormField` with `orientation="horizontal"`, which keeps the switch on the right.
- **Rationale**: It is the component that the other fields of this form use, and no IDs have to be managed.
- **Alternatives considered**: `aria-label`: repeats the text and leaves the visible label without a function. `aria-labelledby` with own IDs: more code for the same result.

## R2: Other switches

- **Finding**: All other uses of `USwitch` have a `label` or are inside a `UFormField` with a label.
