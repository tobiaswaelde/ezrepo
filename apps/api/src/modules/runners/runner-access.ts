import type { Prisma } from '../../generated/prisma/client.js';
import type { ApiTokenPermission } from '../api-tokens/api-token-permissions.js';

/** Authenticated runner, reduced to the grants of the token that it used. */
export interface RunnerAccess {
  id: string;
  /** Grants of an API token; absent for a runner token, which can only handle package updates. */
  permissions?: readonly ApiTokenPermission[];
  /** Repositories of an API token; absent for a runner token, which covers all assigned repositories. */
  repositoryIds?: string[];
}

/**
 * Restrict repositories to those that are assigned to the runner and covered by its token.
 *
 * @param runner - Authenticated runner.
 * @returns A Prisma predicate limiting results to permitted repositories.
 */
export function whereRunnerRepository(runner: RunnerAccess): Prisma.RepositoryWhereInput {
  return {
    ...(runner.repositoryIds && { id: { in: runner.repositoryIds } }),
    runnerAssignment: { runnerId: runner.id },
  };
}
