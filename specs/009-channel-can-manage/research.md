# Research: Correct canManage After Changing a Notification Channel

## R1: Cause

- **Finding**: `create` and `update` call `fromModel` without its second argument, which defaults to `false`. `list` and `query` pass it.
- **Decision**: Pass the role check in all three handlers through one helper, and remove the default value.
- **Rationale**: Without a default, the compiler reports a missing value. The error cannot come back unnoticed.
- **Alternatives considered**: Return `true` directly, because the service already rejects other users: correct today, but it would repeat the rule in another form.

## R2: Other DTOs

- **Finding**: `canManage` of update requests is computed from the ability of the caller and is not affected.
