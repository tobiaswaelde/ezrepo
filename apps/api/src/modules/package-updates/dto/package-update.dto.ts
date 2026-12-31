import { subject } from '@casl/ability';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { CaslAction } from '../../../casl/casl-action.js';
import { CaslSubject } from '../../../casl/casl-subject.js';
import type { AppAbility } from '../../../casl/types.js';
import {
  type PackageUpdate,
  type PackageUpdateType,
  type Repository,
  UpdateRequestState,
} from '../../../generated/prisma/client.js';

const outdatedAfterMs = 48 * 60 * 60_000;

/** Package update with the repository data shown in the overview. */
export type PackageUpdateResourceModel = PackageUpdate & {
  activeRequestItem: { updateRequest: { state: UpdateRequestState }; updateRequestId: string } | null;
  repository: Pick<Repository, 'name' | 'owner'>;
};

/**
 * Decide whether an inventory is too old to describe the current state.
 *
 * @param capturedAt - Time at which the runner captured the inventory.
 * @param now - Reference time for deterministic time-dependent calculations.
 * @returns Whether the inventory is older than 48 hours.
 */
export function isInventoryOutdated(capturedAt: Date, now = new Date()): boolean {
  return now.getTime() - capturedAt.getTime() > outdatedAfterMs;
}

/** Available version of one package in one repository. */
export class PackageUpdateDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) repositoryId!: string;
  @ApiProperty() repositoryOwner!: string;
  @ApiProperty() repositoryName!: string;
  @ApiProperty() manager!: string;
  @ApiProperty() manifest!: string;
  @ApiProperty() packageName!: string;
  @ApiProperty() currentVersion!: string;
  @ApiProperty() newVersion!: string;
  @ApiProperty({ enum: ['MAJOR', 'MINOR', 'PATCH'] }) updateType!: PackageUpdateType;
  @ApiPropertyOptional({
    description: 'Whether the update fixes an open vulnerability; null without access to security alerts.',
    nullable: true,
    type: Boolean,
  })
  fixesSecurityAlert!: boolean | null;
  @ApiPropertyOptional({ description: 'Active request for this update.', format: 'uuid', nullable: true, type: String })
  activeRequestId!: string | null;
  @ApiPropertyOptional({
    description: 'State of the active request; null without an active request.',
    enum: UpdateRequestState,
    nullable: true,
  })
  activeRequestState!: UpdateRequestState | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;

  /**
   * Map a persisted update and hide its security marker from users without alert access.
   *
   * @param model - Persisted update with its repository.
   * @param ability - Caller ability that decides about the security marker.
   * @returns The public package-update representation.
   */
  static fromModel(model: PackageUpdateResourceModel, ability: AppAbility): PackageUpdateDto {
    const canReadAlerts = ability.can(
      CaslAction.Read,
      subject(CaslSubject.SecurityAlert, { repositoryId: model.repositoryId }),
    );
    return {
      activeRequestId: model.activeRequestItem?.updateRequestId ?? null,
      activeRequestState: model.activeRequestItem?.updateRequest.state ?? null,
      createdAt: model.createdAt,
      currentVersion: model.currentVersion,
      fixesSecurityAlert: canReadAlerts ? model.fixesSecurityAlert : null,
      id: model.id,
      manager: model.manager,
      manifest: model.manifest,
      newVersion: model.newVersion,
      packageName: model.packageName,
      repositoryId: model.repositoryId,
      repositoryName: model.repository.name,
      repositoryOwner: model.repository.owner,
      updateType: model.updateType,
    };
  }
}

/** Age of the package inventory of one visible repository. */
export class PackageInventoryStatusDto {
  @ApiProperty({ format: 'uuid' }) repositoryId!: string;
  @ApiProperty() repositoryOwner!: string;
  @ApiProperty() repositoryName!: string;
  @ApiProperty({ format: 'date-time' }) capturedAt!: Date;
  @ApiProperty({ description: 'Whether the inventory is older than 48 hours.' }) outdated!: boolean;
}

/** Permission-scoped counters, filter values, and inventory ages for the overview. */
export class PackageUpdateOverviewDto {
  @ApiProperty() available!: number;
  @ApiProperty() major!: number;
  @ApiPropertyOptional({ description: 'Null without access to any security alerts.', nullable: true, type: Number })
  security!: number | null;
  @ApiProperty({ type: [String] }) managers!: string[];
  @ApiProperty({ type: [PackageInventoryStatusDto] }) inventories!: PackageInventoryStatusDto[];
}
