import { createHash, randomUUID } from 'node:crypto';

import type { PrismaService } from '../../prisma/prisma.service.js';

/**
 * Register a runner with an own token, as versions before API tokens did.
 *
 * @param prisma - Database client of the test database.
 * @param name - Name of the runner.
 * @param repositoryIds - Repositories that no other runner uses.
 * @returns The identifier and the token of the runner.
 */
export async function createRunnerWithToken(
  prisma: PrismaService,
  name: string,
  repositoryIds: string[],
): Promise<{ id: string; token: string }> {
  const token = `ezrepo_runner_${randomUUID()}`;
  const { id } = await prisma.runner.create({
    data: {
      name,
      repositories: { create: repositoryIds.map((repositoryId) => ({ repairRules: [], repositoryId })) },
      tokenHash: createHash('sha256').update(token).digest('hex'),
      tokenPrefix: token.slice(0, 20),
    },
  });
  return { id, token };
}
