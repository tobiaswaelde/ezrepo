import { type Prisma, WorkItemDecisionKind, WorkItemKind, WorkItemState } from '../../generated/prisma/client.js';

/** Facts that can move a work item to another status. */
export type WorkItemEvent =
  | { type: Exclude<WorkItemDecisionKind, 'RETRY'> }
  /** The retry continues with the status before the failure. */
  | { failedState: WorkItemState; type: 'RETRY' }
  | { type: 'ACCESS_LOST' }
  | { type: 'CLOSED' }
  | { type: 'CONTENT_CHANGED' }
  | { type: 'LINKED_PULL_REQUEST_CLOSED' }
  | { type: 'LINKED_PULL_REQUEST_MERGED' }
  | { type: 'PLAN_REPORTED' }
  | { type: 'PULL_REQUEST_REPORTED' }
  | { type: 'REOPENED' }
  | { type: 'TASK_FAILED' };

interface TransitionRule {
  from: readonly WorkItemState[];
  /** Limits the rule to one kind. */
  kind?: WorkItemKind;
  to: WorkItemState;
}

const { APPROVED, DONE, FAILED, IN_PROGRESS, IN_REVIEW, NEW, PLANNED, REJECTED } = WorkItemState;

const rules: Record<Exclude<WorkItemEvent['type'], 'RETRY'>, TransitionRule> = {
  ACCESS_LOST: { from: [APPROVED, IN_PROGRESS], to: NEW },
  APPROVE: { from: [NEW], to: APPROVED },
  APPROVE_PLAN: { from: [PLANNED], kind: WorkItemKind.ISSUE, to: IN_PROGRESS },
  CLOSED: { from: [NEW, APPROVED, PLANNED, IN_PROGRESS, IN_REVIEW, REJECTED, FAILED], to: DONE },
  CONTENT_CHANGED: { from: [APPROVED, PLANNED, IN_PROGRESS, FAILED], to: NEW },
  LINKED_PULL_REQUEST_CLOSED: { from: [IN_REVIEW], kind: WorkItemKind.ISSUE, to: FAILED },
  LINKED_PULL_REQUEST_MERGED: { from: [IN_REVIEW], kind: WorkItemKind.ISSUE, to: DONE },
  PLAN_REPORTED: { from: [APPROVED], kind: WorkItemKind.ISSUE, to: PLANNED },
  PULL_REQUEST_REPORTED: { from: [IN_PROGRESS], kind: WorkItemKind.ISSUE, to: IN_REVIEW },
  RECONSIDER: { from: [REJECTED], to: NEW },
  REJECT: { from: [NEW, PLANNED, IN_REVIEW, FAILED], to: REJECTED },
  REOPENED: { from: [DONE], to: NEW },
  // The target depends on the current status, see below.
  REQUEST_CHANGES: { from: [PLANNED, IN_REVIEW], kind: WorkItemKind.ISSUE, to: APPROVED },
  TASK_FAILED: { from: [APPROVED, IN_PROGRESS], to: FAILED },
  WITHDRAW: { from: [APPROVED, IN_PROGRESS], to: NEW },
};

/** Selection of the change that a retry reverts. */
export const lastFailure = {
  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  select: { fromState: true, toState: true },
  take: 1,
  where: { toState: FAILED },
} satisfies Prisma.WorkItemTransitionFindManyArgs;

/**
 * Convert a decision to the event that it causes.
 *
 * @param kind - Decision of a user.
 * @param failedState - Status before the last failure, or null when the item never failed.
 * @returns The event, or null for a retry without a failure.
 */
export function toDecisionEvent(kind: WorkItemDecisionKind, failedState: WorkItemState | null): WorkItemEvent | null {
  if (kind !== WorkItemDecisionKind.RETRY) return { type: kind };
  return failedState && { failedState, type: kind };
}

/**
 * Decide which status follows an event.
 *
 * @param kind - Whether the item is an issue or a pull request.
 * @param state - Current status of the item.
 * @param event - Decision of a user, or fact reported by the runner or the provider synchronization.
 * @returns The next status, or null when the event is not allowed in the current status.
 */
export function nextWorkItemState(
  kind: WorkItemKind,
  state: WorkItemState,
  event: WorkItemEvent,
): WorkItemState | null {
  if (event.type === 'RETRY') {
    if (state !== FAILED) return null;
    // A closed pull request needs a new implementation, not a new review.
    if (event.failedState === IN_REVIEW) return kind === WorkItemKind.ISSUE ? IN_PROGRESS : null;
    return event.failedState === APPROVED || (event.failedState === IN_PROGRESS && kind === WorkItemKind.ISSUE)
      ? event.failedState
      : null;
  }
  const rule = rules[event.type];
  if (!rule.from.includes(state) || (rule.kind && rule.kind !== kind)) return null;
  return event.type === 'REQUEST_CHANGES' && state === IN_REVIEW ? IN_PROGRESS : rule.to;
}
