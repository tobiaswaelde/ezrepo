import { UpdateRequestState } from '../../generated/prisma/client.js';
import { activeUpdateRequestStates, nextUpdateRequestState, type UpdateRequestEvent } from './update-request-state.js';

type Transitions = Partial<Record<UpdateRequestState, UpdateRequestState>>;

const anyActive = (next: UpdateRequestState): Transitions =>
  Object.fromEntries(activeUpdateRequestStates.map((state) => [state, next]));

/** Every allowed transition. All other combinations must be refused. */
const table: Array<[UpdateRequestEvent, Transitions]> = [
  [{ type: 'PULL_REQUEST_REPORTED' }, { QUEUED: 'CHECKING' }],
  [{ type: 'APPLY_FAILED' }, { QUEUED: 'NEEDS_HELP' }],
  [
    { confirmationRequired: false, type: 'CHECKS_PASSED' },
    { CHECKING: 'MERGING', NEEDS_HELP: 'MERGING' },
  ],
  [
    { confirmationRequired: true, type: 'CHECKS_PASSED' },
    { CHECKING: 'AWAITING_MERGE', NEEDS_HELP: 'AWAITING_MERGE' },
  ],
  [{ repairAvailable: true, type: 'CHECKS_FAILED' }, { CHECKING: 'REPAIRING' }],
  [{ repairAvailable: false, type: 'CHECKS_FAILED' }, { CHECKING: 'NEEDS_HELP' }],
  [
    { repairAvailable: true, type: 'REPAIR_UNSUCCESSFUL' },
    { AI_REPAIRING: 'NEEDS_HELP', REPAIRING: 'REPAIRING' },
  ],
  [
    { repairAvailable: false, type: 'REPAIR_UNSUCCESSFUL' },
    { AI_REPAIRING: 'NEEDS_HELP', REPAIRING: 'NEEDS_HELP' },
  ],
  [
    { type: 'HEAD_CHANGED' },
    {
      AI_REPAIRING: 'CHECKING',
      AWAITING_MERGE: 'CHECKING',
      MERGING: 'CHECKING',
      NEEDS_HELP: 'CHECKING',
      REPAIRING: 'CHECKING',
    },
  ],
  [{ type: 'AI_CONFIRMED' }, { NEEDS_HELP: 'AI_REPAIRING' }],
  [{ type: 'MERGE_CONFIRMED' }, { AWAITING_MERGE: 'MERGING' }],
  [{ type: 'MERGE_REFUSED' }, { MERGING: 'AWAITING_MERGE' }],
  [{ type: 'MERGED' }, anyActive('COMPLETED')],
  [{ type: 'CANCELLED' }, anyActive('CANCELLED')],
];

describe('update request state', () => {
  const cases = table.flatMap(([event, transitions]) =>
    Object.values(UpdateRequestState).map(
      (state) => [state, JSON.stringify(event), transitions[state] ?? null, event] as const,
    ),
  );

  it.each(cases)('moves %s on %s to %s', (state, _, expected, event) => {
    expect(nextUpdateRequestState(state, event)).toBe(expected);
  });
});
