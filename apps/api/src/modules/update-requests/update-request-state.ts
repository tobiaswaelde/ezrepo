import { UpdateRequestState } from '../../generated/prisma/client.js';

/** Facts that can move an update request to another state. */
export type UpdateRequestEvent =
  | { type: 'APPLY_FAILED' }
  | { type: 'AI_CONFIRMED' }
  | { type: 'CANCELLED' }
  | { type: 'CHECKS_FAILED'; repairAvailable: boolean }
  | { type: 'CHECKS_PASSED'; confirmationRequired: boolean }
  | { type: 'HEAD_CHANGED' }
  | { type: 'MERGE_CONFIRMED' }
  | { type: 'MERGE_REFUSED' }
  | { type: 'MERGED' }
  | { type: 'PULL_REQUEST_REPORTED' }
  | { type: 'REPAIR_UNSUCCESSFUL'; repairAvailable: boolean };

/** States that no event can leave. */
export const finalUpdateRequestStates: readonly UpdateRequestState[] = [
  UpdateRequestState.COMPLETED,
  UpdateRequestState.CANCELLED,
];

/** States in which a request still blocks its package updates for other requests. */
export const activeUpdateRequestStates: readonly UpdateRequestState[] = Object.values(UpdateRequestState).filter(
  (state) => !finalUpdateRequestStates.includes(state),
);

/**
 * Decide which state follows an event.
 *
 * @param state - Current state of the update request.
 * @param event - Fact reported by a user, the runner, or the provider synchronization.
 * @returns The next state, or null when the event is not allowed in the current state.
 */
export function nextUpdateRequestState(
  state: UpdateRequestState,
  event: UpdateRequestEvent,
): UpdateRequestState | null {
  if (finalUpdateRequestStates.includes(state)) return null;

  const from = (...states: UpdateRequestState[]) => states.includes(state);
  switch (event.type) {
    case 'CANCELLED':
      return UpdateRequestState.CANCELLED;
    case 'MERGED':
      return UpdateRequestState.COMPLETED;
    case 'PULL_REQUEST_REPORTED':
      return from(UpdateRequestState.QUEUED) ? UpdateRequestState.CHECKING : null;
    case 'APPLY_FAILED':
      return from(UpdateRequestState.QUEUED) ? UpdateRequestState.NEEDS_HELP : null;
    case 'CHECKS_PASSED':
      // A failed check can pass after a rerun, without a new head commit.
      if (!from(UpdateRequestState.CHECKING, UpdateRequestState.NEEDS_HELP)) return null;
      return event.confirmationRequired ? UpdateRequestState.AWAITING_MERGE : UpdateRequestState.MERGING;
    case 'CHECKS_FAILED':
      if (!from(UpdateRequestState.CHECKING)) return null;
      return event.repairAvailable ? UpdateRequestState.REPAIRING : UpdateRequestState.NEEDS_HELP;
    case 'REPAIR_UNSUCCESSFUL':
      if (from(UpdateRequestState.AI_REPAIRING)) return UpdateRequestState.NEEDS_HELP;
      if (!from(UpdateRequestState.REPAIRING)) return null;
      return event.repairAvailable ? UpdateRequestState.REPAIRING : UpdateRequestState.NEEDS_HELP;
    case 'HEAD_CHANGED':
      return from(UpdateRequestState.QUEUED, UpdateRequestState.CHECKING) ? null : UpdateRequestState.CHECKING;
    case 'AI_CONFIRMED':
      return from(UpdateRequestState.NEEDS_HELP) ? UpdateRequestState.AI_REPAIRING : null;
    case 'MERGE_CONFIRMED':
      return from(UpdateRequestState.AWAITING_MERGE) ? UpdateRequestState.MERGING : null;
    case 'MERGE_REFUSED':
      return from(UpdateRequestState.MERGING) ? UpdateRequestState.AWAITING_MERGE : null;
  }
}
