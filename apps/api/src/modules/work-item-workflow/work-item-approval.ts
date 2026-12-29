import { type Prisma, type PullRequest, WorkItemDecisionKind } from '../../generated/prisma/client.js';
import { findChecks } from '../workflow-runs/commit-checks.js';

/** Reasons why a pull request cannot be approved while its approval would merge it. */
export const approvalBlockers = ['DRAFT', 'NO_CHECKS'] as const;

/** Reason why a pull request cannot be approved while its approval would merge it. */
export type ApprovalBlocker = (typeof approvalBlockers)[number];

/**
 * Check whether a decision lets the automation start.
 *
 * @param kind - Decision of a user.
 * @returns Whether the decision needs content that the automation can handle.
 */
export function startsWork(kind: WorkItemDecisionKind): boolean {
  return kind === WorkItemDecisionKind.APPROVE || kind === WorkItemDecisionKind.RETRY;
}

/**
 * Find the reason why a pull request cannot be approved. Without automation, an approval has no such condition.
 *
 * @param client - Database client or running transaction.
 * @param item - Work item with its pull request and the activation of its repository.
 * @param item.pullRequest - Synchronized pull request, or null for an issue.
 * @param item.repository - Repository of the item.
 * @param item.repository.mergesEnabledAt - Start of the automation, or null while it is disabled.
 * @returns The first reason, or null when an approval is possible.
 */
export async function findApprovalBlocker(
  client: Prisma.TransactionClient,
  item: {
    pullRequest: Pick<PullRequest, 'draft' | 'headSha' | 'id'> | null;
    repository: { mergesEnabledAt: Date | null };
  },
): Promise<ApprovalBlocker | null> {
  if (!item.pullRequest || !item.repository.mergesEnabledAt) return null;
  if (item.pullRequest.draft) return 'DRAFT';
  return (await findChecks(client, item.pullRequest)).type === 'MISSING' ? 'NO_CHECKS' : null;
}
