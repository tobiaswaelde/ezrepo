import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsUUID, Matches } from 'class-validator';

import {
  PackageUpdateType,
  type Prisma,
  UpdateCancelReason,
  UpdateDecisionKind,
  UpdateJobErrorCode,
  UpdateJobKind,
  UpdateJobStatus,
  UpdateRequestState,
} from '../../../generated/prisma/client.js';

const updateBlockers = ['PROVIDER_NOT_SUPPORTED', 'NOT_ENABLED', 'NO_RUNNER', 'NO_CHECKS'] as const;

/** Reason why updates of a repository cannot be approved. */
export type UpdateBlocker = (typeof updateBlockers)[number];

const aiRepairBlockers = ['ALREADY_ATTEMPTED', 'NO_PULL_REQUEST', 'NO_CODING_PROJECT'] as const;

/** Reason why no AI attempt can be allowed for a request that needs help. */
export type AiRepairBlocker = (typeof aiRepairBlockers)[number];

/** Relations required to describe a request in a list. */
export const updateRequestInclude = {
  items: { orderBy: [{ packageName: 'asc' }, { manifest: 'asc' }, { id: 'asc' }] },
  repository: { select: { name: true, owner: true } },
} satisfies Prisma.UpdateRequestInclude;

/** Relations required to describe a request with its history. */
export const updateRequestDetailInclude = {
  ...updateRequestInclude,
  decisions: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  jobs: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  repository: {
    select: {
      aiTimeLimitMinutes: true,
      codingProjectKey: true,
      name: true,
      owner: true,
      runnerAssignment: { select: { runner: { select: { lastSeenAt: true } } } },
    },
  },
} satisfies Prisma.UpdateRequestInclude;

/** Persisted request with the relations of `updateRequestInclude`. */
export type UpdateRequestModel = Prisma.UpdateRequestGetPayload<{ include: typeof updateRequestInclude }>;

/** Persisted request with the relations of `updateRequestDetailInclude`. */
export type UpdateRequestDetailModel = Prisma.UpdateRequestGetPayload<{ include: typeof updateRequestDetailInclude }>;

/** Approval of one major update, or of a bundle of patch and minor updates of one repository. */
export class CreateUpdateRequestDto {
  @ApiProperty({ format: 'uuid', isArray: true, maxItems: 200, minItems: 1, type: String })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  packageUpdateIds!: string[];
}

/** Confirmation of a merge or an AI repair for exactly the commit that the user has seen. */
export class ConfirmUpdateCommitDto {
  @ApiProperty({ example: '9f2c0b7f4c1d4e6a8b0c2d4e6f8a0b1c2d3e4f50' })
  @Matches(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/)
  headSha!: string;
}

/** Exact version change covered by an approval. */
export class UpdateRequestItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() manager!: string;
  @ApiProperty() manifest!: string;
  @ApiProperty() packageName!: string;
  @ApiProperty() fromVersion!: string;
  @ApiProperty() toVersion!: string;
  @ApiProperty({ enum: PackageUpdateType }) updateType!: PackageUpdateType;
}

/** Decision made by a user. */
export class UpdateDecisionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: UpdateDecisionKind }) kind!: UpdateDecisionKind;
  @ApiProperty() username!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) headSha!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
}

/** Step performed by the runner. */
export class UpdateJobDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: UpdateJobKind }) kind!: UpdateJobKind;
  @ApiPropertyOptional({ nullable: true, type: String }) repairRule!: string | null;
  @ApiProperty({ enum: UpdateJobStatus }) status!: UpdateJobStatus;
  @ApiPropertyOptional({ enum: UpdateJobErrorCode, nullable: true }) errorCode!: UpdateJobErrorCode | null;
  @ApiProperty() attempt!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String }) startedAt!: Date | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String }) finishedAt!: Date | null;
}

/** Approved update or bundle with its progress. */
export class UpdateRequestDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) repositoryId!: string;
  @ApiProperty() repositoryOwner!: string;
  @ApiProperty() repositoryName!: string;
  @ApiProperty({ enum: UpdateRequestState }) state!: UpdateRequestState;
  @ApiProperty({ format: 'date-time' }) stateChangedAt!: Date;
  @ApiProperty({ description: 'Largest update type of the bundle.', enum: PackageUpdateType })
  updateType!: PackageUpdateType;
  @ApiPropertyOptional({ enum: UpdateCancelReason, nullable: true }) cancelReason!: UpdateCancelReason | null;
  @ApiPropertyOptional({ nullable: true, type: String }) pullRequestNumber!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) headSha!: string | null;
  @ApiPropertyOptional({ format: 'uri', nullable: true, type: String }) failureUrl!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String }) finishedAt!: Date | null;
  @ApiProperty({ type: [UpdateRequestItemDto] }) items!: UpdateRequestItemDto[];

  /**
   * Map a persisted request to its public representation.
   *
   * @param model - Persisted request with its items and repository.
   * @returns The public update-request representation.
   */
  static fromModel(model: UpdateRequestModel): UpdateRequestDto {
    return {
      cancelReason: model.cancelReason,
      createdAt: model.createdAt,
      failureUrl: model.failureUrl,
      finishedAt: model.finishedAt,
      headSha: model.headSha,
      id: model.id,
      items: model.items.map((item) => ({
        fromVersion: item.fromVersion,
        id: item.id,
        manager: item.manager,
        manifest: item.manifest,
        packageName: item.packageName,
        toVersion: item.toVersion,
        updateType: item.updateType,
      })),
      pullRequestNumber: model.pullRequestNumber,
      repositoryId: model.repositoryId,
      repositoryName: model.repository.name,
      repositoryOwner: model.repository.owner,
      state: model.state,
      stateChangedAt: model.stateChangedAt,
      updateType: model.updateType,
    };
  }
}

/** Update request with its complete history. */
export class UpdateRequestDetailDto extends UpdateRequestDto {
  @ApiProperty({ description: 'Whether the caller may cancel the request, confirm its merge, and allow an AI repair.' })
  canManage!: boolean;
  @ApiPropertyOptional({
    description: 'Null when an AI repair can be allowed.',
    enum: aiRepairBlockers,
    nullable: true,
  })
  aiRepairBlocker!: AiRepairBlocker | null;
  @ApiProperty({ description: 'Maximum duration of an AI repair in minutes.' }) aiTimeLimitMinutes!: number;
  @ApiPropertyOptional({ format: 'uri', nullable: true, type: String }) pullRequestUrl!: string | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String }) runnerLastSeenAt!: Date | null;
  @ApiProperty({ type: [UpdateDecisionDto] }) decisions!: UpdateDecisionDto[];
  @ApiProperty({ type: [UpdateJobDto] }) jobs!: UpdateJobDto[];

  /**
   * Map a persisted request with its history to its public representation.
   *
   * @param model - Persisted request with items, decisions, and jobs.
   * @param context - Link to the synchronized pull request and the management right of the caller.
   * @returns The public representation with its history.
   */
  static fromDetailModel(
    model: UpdateRequestDetailModel,
    context: { aiRepairBlocker: AiRepairBlocker | null; canManage: boolean; pullRequestUrl: string | null },
  ): UpdateRequestDetailDto {
    return {
      ...UpdateRequestDto.fromModel(model),
      ...context,
      aiTimeLimitMinutes: model.repository.aiTimeLimitMinutes,
      decisions: model.decisions.map((decision) => ({
        createdAt: decision.createdAt,
        headSha: decision.headSha,
        id: decision.id,
        kind: decision.kind,
        username: decision.username,
      })),
      jobs: model.jobs.map((job) => ({
        attempt: job.attempt,
        createdAt: job.createdAt,
        errorCode: job.errorCode,
        finishedAt: job.finishedAt,
        id: job.id,
        kind: job.kind,
        repairRule: job.repairRule || null,
        startedAt: job.startedAt,
        status: job.status,
      })),
      runnerLastSeenAt: model.repository.runnerAssignment?.runner.lastSeenAt ?? null,
    };
  }
}

/** Whether package updates of one repository can be approved by the caller. */
export class UpdateRepositoryStatusDto {
  @ApiProperty({ format: 'uuid' }) repositoryId!: string;
  @ApiProperty() repositoryOwner!: string;
  @ApiProperty() repositoryName!: string;
  @ApiPropertyOptional({ description: 'Null when updates can be approved.', enum: updateBlockers, nullable: true })
  blocker!: UpdateBlocker | null;
  @ApiProperty() canManage!: boolean;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String }) runnerLastSeenAt!: Date | null;
}
