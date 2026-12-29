import { WorkItemKind, WorkItemState } from '../../generated/prisma/client.js';
import { nextWorkItemState, type WorkItemEvent } from './work-item-state.js';

type Transitions = Partial<Record<WorkItemState, WorkItemState>>;

/** Allowed transitions from the data model. Every other combination must be refused. */
const issueTransitions: Record<Exclude<WorkItemEvent['type'], 'RETRY'>, Transitions> = {
  ACCESS_LOST: { APPROVED: 'NEW', IN_PROGRESS: 'NEW' },
  APPROVE: { NEW: 'APPROVED' },
  APPROVE_PLAN: { PLANNED: 'IN_PROGRESS' },
  CLOSED: {
    APPROVED: 'DONE',
    FAILED: 'DONE',
    IN_PROGRESS: 'DONE',
    IN_REVIEW: 'DONE',
    NEW: 'DONE',
    PLANNED: 'DONE',
    REJECTED: 'DONE',
  },
  CONTENT_CHANGED: { APPROVED: 'NEW', FAILED: 'NEW', IN_PROGRESS: 'NEW', PLANNED: 'NEW' },
  LINKED_PULL_REQUEST_CLOSED: { IN_REVIEW: 'FAILED' },
  LINKED_PULL_REQUEST_MERGED: { IN_REVIEW: 'DONE' },
  PLAN_REPORTED: { APPROVED: 'PLANNED' },
  PULL_REQUEST_REPORTED: { IN_PROGRESS: 'IN_REVIEW' },
  RECONSIDER: { REJECTED: 'NEW' },
  REJECT: { FAILED: 'REJECTED', IN_REVIEW: 'REJECTED', NEW: 'REJECTED', PLANNED: 'REJECTED' },
  REOPENED: { DONE: 'NEW' },
  REQUEST_CHANGES: { IN_REVIEW: 'IN_PROGRESS', PLANNED: 'APPROVED' },
  TASK_FAILED: { APPROVED: 'FAILED', IN_PROGRESS: 'FAILED' },
  WITHDRAW: { APPROVED: 'NEW', IN_PROGRESS: 'NEW' },
};
const issueOnly = new Set([
  'APPROVE_PLAN',
  'LINKED_PULL_REQUEST_CLOSED',
  'LINKED_PULL_REQUEST_MERGED',
  'PLAN_REPORTED',
  'PULL_REQUEST_REPORTED',
  'REQUEST_CHANGES',
]);
const cases = Object.entries(issueTransitions).flatMap(([type, transitions]) =>
  Object.values(WorkItemKind).flatMap((kind) =>
    Object.values(WorkItemState).map((state) => {
      const expected = kind === 'PULL_REQUEST' && issueOnly.has(type) ? null : (transitions[state] ?? null);
      return [kind, state, type, expected] as const;
    }),
  ),
);

describe('nextWorkItemState', () => {
  it.each(cases)('%s in %s after %s becomes %s', (kind, state, type, expected) => {
    expect(nextWorkItemState(kind, state, { type } as WorkItemEvent)).toBe(expected);
  });

  it.each([
    ['ISSUE', 'APPROVED', 'APPROVED'],
    ['ISSUE', 'IN_PROGRESS', 'IN_PROGRESS'],
    ['ISSUE', 'IN_REVIEW', 'IN_PROGRESS'],
    ['ISSUE', 'NEW', null],
    ['PULL_REQUEST', 'APPROVED', 'APPROVED'],
    ['PULL_REQUEST', 'IN_REVIEW', null],
    ['PULL_REQUEST', 'IN_PROGRESS', null],
  ] as const)('retries a failed %s from %s as %s', (kind, failedState, expected) => {
    expect(nextWorkItemState(kind, 'FAILED', { failedState, type: 'RETRY' })).toBe(expected);
  });

  it.each(Object.values(WorkItemState).filter((state) => state !== 'FAILED'))('does not retry %s', (state) => {
    expect(nextWorkItemState('ISSUE', state, { failedState: 'APPROVED', type: 'RETRY' })).toBeNull();
  });
});
