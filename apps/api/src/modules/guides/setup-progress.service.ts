import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { SetupProgressDto } from './dto/setup-progress.dto.js';

/** Derives the progress of the first setup from existing records. */
@Injectable()
export class SetupProgressService {
  /**
   * Initialize SetupProgressService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Calculate which steps are finished, and which repository needs its webhook next.
   *
   * @returns The progress without any secret.
   */
  async get(): Promise<SetupProgressDto> {
    const [account, repository, configured, received, waiting, withoutSecret] = await Promise.all([
      this.prisma.providerAccount.findFirst({ select: { id: true }, where: { enabled: true } }),
      this.findNewest({}),
      this.findNewest({ encryptedWebhookSecret: { not: null } }),
      this.findNewest({ webhookDeliveries: { some: {} } }),
      this.findNewest({ encryptedWebhookSecret: { not: null }, webhookDeliveries: { none: {} } }),
      this.findNewest({ encryptedWebhookSecret: null }),
    ]);
    return {
      providerAccount: account !== null,
      repository: repository !== null,
      targetRepositoryId: waiting ?? withoutSecret,
      webhookConfigured: configured !== null,
      webhookReceived: received !== null,
    };
  }

  /**
   * Find the newest enabled repository with a condition.
   *
   * @param where - Condition for the repository.
   * @returns The identifier, or null without a match.
   */
  private async findNewest(where: Prisma.RepositoryWhereInput): Promise<string | null> {
    const repository = await this.prisma.repository.findFirst({
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: { id: true },
      where: { ...where, enabled: true },
    });
    return repository?.id ?? null;
  }
}
