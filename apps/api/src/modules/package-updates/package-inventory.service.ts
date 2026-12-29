import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { PackageUpdateState, PackageUpdateType, type Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { type RunnerAccess, whereRunnerRepository } from '../runners/runner-access.js';
import type { InventoryUpdateDto, PackageInventoryDto } from './dto/package-inventory.dto.js';
import { SecurityUpdateService } from './security-update.service.js';

const maximumClockSkewMs = 5 * 60_000;

type UpdateIdentity = Pick<
  InventoryUpdateDto,
  'currentVersion' | 'manager' | 'manifest' | 'newVersion' | 'packageName'
>;

/**
 * Return the comparable identity of one package update within a repository.
 *
 * @param update - Reported or persisted package update.
 * @returns A key that is unique for package, manifest, and versions.
 */
function updateKey(update: UpdateIdentity): string {
  return JSON.stringify([
    update.manager,
    update.manifest,
    update.packageName,
    update.currentVersion,
    update.newVersion,
  ]);
}

/** Replaces the package inventory of a repository with the state reported by its runner. */
@Injectable()
export class PackageInventoryService {
  /**
   * Initialize PackageInventoryService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param securityUpdates - Service marking updates that fix open vulnerabilities.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly securityUpdates: SecurityUpdateService,
  ) {}

  /**
   * Import one inventory. Repeating the same inventory changes nothing.
   *
   * The first inventory is the silent baseline: its updates count as already announced.
   *
   * @param runner - Authenticated runner with the repositories of its token.
   * @param repositoryId - Local identifier of the repository.
   * @param input - Complete reported inventory.
   * @returns A promise that resolves when the inventory is stored.
   * @throws BadRequestException - The inventory was captured in the future.
   * @throws NotFoundException - The repository is not assigned to the runner.
   * @throws ConflictException - A newer inventory is already stored.
   */
  async import(runner: RunnerAccess, repositoryId: string, input: PackageInventoryDto): Promise<void> {
    const now = new Date();
    const capturedAt = new Date(input.capturedAt);
    if (capturedAt.getTime() > now.getTime() + maximumClockSkewMs)
      throw new BadRequestException('The inventory must not be captured in the future.');

    await this.prisma.$transaction(
      async (transaction) => {
        // Updating the assignment also locks it, so concurrent imports of a repository run one after the other.
        const assignment = await transaction.runnerRepository.updateMany({
          data: { repairRules: input.repairRules },
          where: { repository: { AND: [whereRunnerRepository(runner), { enabled: true }] }, repositoryId },
        });
        if (assignment.count === 0) throw new NotFoundException('Repository not found.');

        const inventory = await transaction.packageInventory.findUnique({ where: { repositoryId } });
        if (inventory && capturedAt < inventory.capturedAt)
          throw new ConflictException('A newer inventory is already stored.');
        await this.replaceUpdates(transaction, repositoryId, input.updates, inventory ? null : now);
        await this.securityUpdates.refresh(repositoryId, transaction);
        const data = { capturedAt, commitSha: input.commitSha };
        await transaction.packageInventory.upsert({
          create: { ...data, repositoryId },
          update: data,
          where: { repositoryId },
        });
      },
      { timeout: 30_000 },
    );
  }

  /**
   * Insert new updates, restore reported ones, and mark missing ones as gone.
   *
   * @param transaction - Transaction that holds the lock of the repository inventory.
   * @param repositoryId - Local identifier of the repository.
   * @param reported - Updates of the new inventory, possibly with duplicates.
   * @param announcedAt - Announcement time of new updates, or null when channels must still be notified.
   * @returns A promise that resolves when the updates match the inventory.
   */
  private async replaceUpdates(
    transaction: Prisma.TransactionClient,
    repositoryId: string,
    reported: InventoryUpdateDto[],
    announcedAt: Date | null,
  ): Promise<void> {
    const missing = new Map<string, Prisma.PackageUpdateCreateManyInput>();
    for (const update of reported) {
      const key = updateKey(update);
      if (missing.has(key)) continue;
      const updateType = PackageUpdateType[update.updateType.toUpperCase() as PackageUpdateType];
      missing.set(key, { ...update, announcedAt, repositoryId, updateType });
    }

    const goneIds: string[] = [];
    for (const persisted of await transaction.packageUpdate.findMany({ where: { repositoryId } })) {
      const key = updateKey(persisted);
      const update = missing.get(key);
      missing.delete(key);
      if (!update) {
        if (persisted.state === PackageUpdateState.AVAILABLE) goneIds.push(persisted.id);
      } else if (
        persisted.state !== PackageUpdateState.AVAILABLE ||
        persisted.updateType !== update.updateType ||
        persisted.engineBranch !== update.engineBranch
      ) {
        await transaction.packageUpdate.update({
          data: {
            engineBranch: update.engineBranch,
            state: PackageUpdateState.AVAILABLE,
            updateType: update.updateType,
          },
          where: { id: persisted.id },
        });
      }
    }
    await transaction.packageUpdate.updateMany({
      data: { state: PackageUpdateState.GONE },
      where: { id: { in: goneIds } },
    });
    await transaction.packageUpdate.createMany({ data: [...missing.values()] });
  }
}
