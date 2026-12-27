import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';

import {
  type Prisma,
  UpdateJobErrorCode,
  UpdateJobKind,
  type UpdateRequestItem,
} from '../../../generated/prisma/client.js';

const outcomes = ['SUCCEEDED', 'NO_CHANGE', 'FAILED'] as const;

/** Relations required to describe a leased job. */
export const runnerJobInclude = {
  updateRequest: {
    include: {
      items: { orderBy: [{ packageName: 'asc' }, { manifest: 'asc' }, { id: 'asc' }] },
      repository: { select: { aiTimeLimitMinutes: true, codingProjectKey: true } },
    },
  },
} satisfies Prisma.UpdateJobInclude;

type RunnerJobModel = Prisma.UpdateJobGetPayload<{ include: typeof runnerJobInclude }>;

/** Selection of the jobs that a runner can perform. */
export class RunnerJobClaimDto {
  @ApiPropertyOptional({
    default: ['APPLY', 'REPAIR', 'MERGE'],
    description: 'AI repairs are leased only when they are requested.',
    enum: UpdateJobKind,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(Object.values(UpdateJobKind), { each: true })
  kinds: UpdateJobKind[] = [UpdateJobKind.APPLY, UpdateJobKind.REPAIR, UpdateJobKind.MERGE];
}

/** Exact version change that the runner must apply. */
export class RunnerJobItemDto implements Pick<
  UpdateRequestItem,
  'fromVersion' | 'manager' | 'manifest' | 'packageName' | 'toVersion'
> {
  @ApiProperty({ example: 'npm' }) manager!: string;
  @ApiProperty({ example: 'apps/web/package.json' }) manifest!: string;
  @ApiProperty({ example: 'nuxt' }) packageName!: string;
  @ApiProperty({ example: '4.6.3' }) fromVersion!: string;
  @ApiProperty({ example: '4.6.4' }) toVersion!: string;
}

/** Leased job. It contains only data, never commands, URLs, or credentials. */
export class RunnerJobDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) leaseId!: string;
  @ApiProperty({ format: 'date-time' }) leaseExpiresAt!: Date;
  @ApiProperty({ enum: UpdateJobKind }) kind!: UpdateJobKind;
  @ApiProperty({ format: 'uuid' }) repositoryId!: string;
  @ApiProperty({ example: 'ezrepo/8c0f7f2e-3f0b-4a57-8a6e-0e8f0c5f2b11' }) branchName!: string;
  @ApiProperty({ type: [RunnerJobItemDto] }) items!: RunnerJobItemDto[];
  @ApiPropertyOptional({ nullable: true, type: Number }) pullRequestNumber!: number | null;
  @ApiPropertyOptional({ nullable: true, type: String }) expectedHeadSha!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) repairRule!: string | null;
  @ApiPropertyOptional({ description: 'Name of the coding project for an AI repair.', nullable: true, type: String })
  codingProjectKey!: string | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) timeLimitSeconds!: number | null;

  /**
   * Map a leased job to the data that the runner needs.
   *
   * @param model - Persisted job with its request and items.
   * @param lease - Lease created for the runner.
   * @param lease.expiresAt - Time at which the job becomes available again.
   * @param lease.id - Secret that the runner must repeat.
   * @returns The job without internal state.
   */
  static fromModel(model: RunnerJobModel, lease: { expiresAt: Date; id: string }): RunnerJobDto {
    const { items, pullRequestNumber, repository, repositoryId } = model.updateRequest;
    const aiRepair = model.kind === UpdateJobKind.AI_REPAIR;
    return {
      branchName: `ezrepo/${model.updateRequestId}`,
      codingProjectKey: aiRepair ? repository.codingProjectKey : null,
      expectedHeadSha: model.headSha || null,
      id: model.id,
      items: items.map((item) => ({
        fromVersion: item.fromVersion,
        manager: item.manager,
        manifest: item.manifest,
        packageName: item.packageName,
        toVersion: item.toVersion,
      })),
      kind: model.kind,
      leaseExpiresAt: lease.expiresAt,
      leaseId: lease.id,
      pullRequestNumber: pullRequestNumber === null ? null : Number(pullRequestNumber),
      repairRule: model.repairRule || null,
      repositoryId,
      timeLimitSeconds: aiRepair ? repository.aiTimeLimitMinutes * 60 : null,
    };
  }
}

/** Extension of a lease. */
export class RunnerJobHeartbeatDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  leaseId!: string;
}

/** Outcome of a job. Free-form logs are rejected, so that credentials cannot reach ezRepo. */
export class RunnerJobResultDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  leaseId!: string;

  @ApiProperty({ enum: outcomes })
  @IsIn(outcomes)
  outcome!: (typeof outcomes)[number];

  @ApiPropertyOptional({ nullable: true, type: Number })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  pullRequestNumber?: number | null;

  @ApiPropertyOptional({ example: '9f2c0b7f4c1d4e6a8b0c2d4e6f8a0b1c2d3e4f50', nullable: true, type: String })
  @IsOptional()
  @Matches(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/)
  headSha?: string | null;

  @ApiPropertyOptional({ enum: UpdateJobErrorCode, nullable: true })
  @IsOptional()
  @IsIn(Object.values(UpdateJobErrorCode))
  errorCode?: UpdateJobErrorCode | null;
}
