import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayNotEmpty, ArrayUnique, IsArray, IsIn, IsOptional, IsUUID } from 'class-validator';

import {
  type Prisma,
  WorkItemKind,
  WorkItemTaskErrorCode,
  WorkItemTaskKind,
} from '../../../generated/prisma/client.js';
import type { LabelTaskPayload } from '../../work-item-workflow/label-mirror.service.js';
import type { MergeTaskPayload } from '../../work-item-workflow/work-item-merge.service.js';
import type { RunnerLease } from '../runner-lease.js';

const outcomes = ['SUCCEEDED', 'FAILED'] as const;

/** Relations required to describe a leased task. */
export const workItemTaskInclude = {
  workItem: {
    select: {
      appliedLabel: true,
      issue: { select: { number: true } },
      kind: true,
      pullRequest: { select: { number: true } },
      repositoryId: true,
    },
  },
} satisfies Prisma.WorkItemTaskInclude;

type WorkItemTaskModel = Prisma.WorkItemTaskGetPayload<{ include: typeof workItemTaskInclude }>;

/** Selection of the tasks that a runner can perform. */
export class WorkItemTaskClaimDto {
  @ApiProperty({ description: 'Each kind needs its permission.', enum: WorkItemTaskKind, isArray: true })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(Object.values(WorkItemTaskKind), { each: true })
  kinds!: WorkItemTaskKind[];
}

/** Leased task. It contains only data, never commands, URLs, or credentials. */
export class WorkItemTaskDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) leaseId!: string;
  @ApiProperty({ format: 'date-time' }) leaseExpiresAt!: Date;
  @ApiProperty({ enum: WorkItemTaskKind }) kind!: WorkItemTaskKind;
  @ApiProperty({ format: 'uuid' }) repositoryId!: string;
  @ApiProperty({ enum: WorkItemKind }) itemKind!: WorkItemKind;
  @ApiProperty({ description: 'Number of the issue or pull request.', example: 12 }) number!: number;
  @ApiPropertyOptional({ description: 'Only for LABEL.', example: 'ezrepo-approved', nullable: true, type: String })
  addLabel?: string | null;
  @ApiPropertyOptional({ description: 'Only for LABEL.', nullable: true, type: String })
  removeLabel?: string | null;
  @ApiPropertyOptional({ description: 'Only for MERGE. Any other commit must not be merged.' })
  expectedHeadSha?: string;
  @ApiPropertyOptional({ description: 'Only for MERGE. The approved target branch.', example: 'main' })
  expectedTargetBranch?: string;

  /**
   * Map a leased task to the data that the runner needs.
   *
   * @param model - Persisted task with its item.
   * @param lease - Lease created for the runner.
   * @returns The task without internal state.
   */
  static fromModel(model: WorkItemTaskModel, lease: RunnerLease): WorkItemTaskDto {
    const { appliedLabel, issue, kind, pullRequest, repositoryId } = model.workItem;
    const task: WorkItemTaskDto = {
      id: model.id,
      itemKind: kind,
      kind: model.kind,
      leaseExpiresAt: lease.expiresAt,
      leaseId: lease.id,
      number: Number((issue ?? pullRequest)?.number),
      repositoryId,
    };
    if (model.kind === WorkItemTaskKind.LABEL) {
      const { addLabel } = model.payload as unknown as LabelTaskPayload;
      task.addLabel = addLabel;
      task.removeLabel = appliedLabel === addLabel ? null : appliedLabel;
    }
    if (model.kind === WorkItemTaskKind.MERGE) {
      const { expectedHeadSha, expectedTargetBranch } = model.payload as unknown as MergeTaskPayload;
      Object.assign(task, { expectedHeadSha, expectedTargetBranch });
    }
    return task;
  }
}

/** Outcome of a task. Free-form logs are rejected, so that credentials cannot reach ezRepo. */
export class WorkItemTaskResultDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  leaseId!: string;

  @ApiProperty({ enum: outcomes })
  @IsIn(outcomes)
  outcome!: (typeof outcomes)[number];

  @ApiPropertyOptional({ description: 'Required exactly for FAILED.', enum: WorkItemTaskErrorCode, nullable: true })
  @IsOptional()
  @IsIn(Object.values(WorkItemTaskErrorCode))
  errorCode?: WorkItemTaskErrorCode | null;
}
