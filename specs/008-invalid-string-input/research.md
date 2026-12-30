# Research: Reject Non-String Search and Name Values

## R1: Where the error comes from

- **Finding**: `ValidationPipe` transforms the input before it validates it. `value.trim()` throws a `TypeError` for a list or a number, which the exception filter reports as 500.
- **Decision**: Use `typeof value === 'string' ? value.trim() : value`, the form that `SetupDto` and `CreateRunnerDto` already use.
- **Rationale**: `@IsString()` then rejects the value with its normal message.
- **Alternatives considered**: A shared decorator: it would replace the existing form in ten other places as well, which this fix does not need. Mapping `TypeError` to 400 in the filter: hides real errors.

## R2: Other fields

- **Finding**: A search for `@Transform` shows no other unsafe function. `labels` and `by` only wrap values in a list.
