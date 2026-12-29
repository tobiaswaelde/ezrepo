import type { Prisma, PullRequest, WorkflowRun, WorkflowRunStatus } from '../../generated/prisma/client.js';

/** Time in which a provider creates the checks of a new commit. */
export const checkSettleMs = 60_000;
/** Time after which a commit without checks needs help. */
export const missingChecksMs = 60 * 60_000;

const failedStatuses: WorkflowRunStatus[] = ['FAILED', 'CANCELLED'];
const passedStatuses: WorkflowRunStatus[] = ['SUCCESS', 'SKIPPED'];

type CheckRun = Pick<WorkflowRun, 'awaitingApproval' | 'status' | 'url'>;

/** Combined result of all checks of one commit. */
export type CheckResult =
  { failureUrl: string; type: 'FAILED' } | { type: 'MISSING' } | { type: 'PASSED' } | { type: 'PENDING' };

/**
 * Combine the newest run of every workflow. Pending, unknown, and missing checks never count as passed.
 *
 * @param runs - Newest run of every workflow for the same commit.
 * @returns The combined result.
 */
export function evaluateChecks(runs: CheckRun[]): CheckResult {
  const failed = runs.find(({ status }) => failedStatuses.includes(status));
  if (failed) return { failureUrl: failed.url, type: 'FAILED' };
  if (runs.length === 0) return { type: 'MISSING' };
  const passed =
    runs.every(({ awaitingApproval, status }) => !awaitingApproval && passedStatuses.includes(status)) &&
    runs.some(({ status }) => status === 'SUCCESS');
  return { type: passed ? 'PASSED' : 'PENDING' };
}

/**
 * Evaluate the newest run of every workflow for the head commit of a pull request.
 *
 * @param client - Database client or running transaction.
 * @param pullRequest - Synchronized pull request.
 * @returns The combined result.
 */
export async function findChecks(
  client: Prisma.TransactionClient,
  pullRequest: Pick<PullRequest, 'headSha' | 'id'>,
): Promise<CheckResult> {
  // Without a known commit, a condition on the commit would accept the runs of every commit without one.
  if (!pullRequest.headSha) return { type: 'MISSING' };
  return evaluateChecks(
    await client.workflowRun.findMany({
      distinct: ['workflowId', 'scopeKey'],
      orderBy: [{ providerCreatedAt: 'desc' }, { id: 'desc' }],
      select: { awaitingApproval: true, status: true, url: true },
      where: { headSha: pullRequest.headSha, pullRequestId: pullRequest.id },
    }),
  );
}
