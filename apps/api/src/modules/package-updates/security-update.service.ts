import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { fixesAlert } from './security-update.js';

/** Keeps the security marker of available updates in line with open dependency alerts. */
@Injectable()
export class SecurityUpdateService {
  /**
   * Initialize SecurityUpdateService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Mark the available updates of one repository that fix an open vulnerability.
   *
   * @param repositoryId - Local identifier of the repository whose inventory or alerts changed.
   * @param client - Transaction to use; defaults to the application database client.
   * @returns A promise that resolves when all markers are current.
   */
  async refresh(repositoryId: string, client: Prisma.TransactionClient = this.prisma): Promise<void> {
    const alerts = await client.securityAlert.findMany({
      select: { ecosystem: true, fixedVersion: true, packageName: true },
      where: { fixedVersion: { not: null }, kind: 'DEPENDENCY', repositoryId, state: 'OPEN' },
    });
    const updates = await client.packageUpdate.findMany({
      select: { currentVersion: true, id: true, manager: true, newVersion: true, packageName: true },
      where: { repositoryId, state: 'AVAILABLE' },
    });
    const ids = updates.filter((update) => alerts.some((alert) => fixesAlert(update, alert))).map(({ id }) => id);
    await client.packageUpdate.updateMany({
      data: { fixesSecurityAlert: true },
      where: { fixesSecurityAlert: false, id: { in: ids } },
    });
    await client.packageUpdate.updateMany({
      data: { fixesSecurityAlert: false },
      where: { fixesSecurityAlert: true, id: { notIn: ids }, repositoryId },
    });
  }
}
