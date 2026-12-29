import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsUUID, Matches } from 'class-validator';

import {
  type Prisma,
  WorkItemDecisionKind,
  WorkItemKind,
  WorkItemState,
  WorkItemStateReason,
} from '../../../generated/prisma/client.js';
import { IssueDto, PullRequestDto, workItemInclude } from '../../work-items/dto.js';
import { createMarkdownExcerpt } from '../markdown-excerpt.js';
import { type ApprovalBlocker, approvalBlockers } from '../work-item-approval.js';
import { fingerprintWorkItem } from '../work-item-fingerprint.js';
import { lastFailure } from '../work-item-state.js';

const subjectSelect = { body: true, number: true, providerCreatedAt: true, title: true } as const;

/** Relations required to describe an item in the list. */
export const workItemListInclude = {
  issue: { select: subjectSelect },
  pullRequest: { select: subjectSelect },
  repository: { select: { enabled: true, name: true, owner: true } },
  transitions: lastFailure,
} satisfies Prisma.WorkItemInclude;

/** Relations required to describe an item with its content and history. */
export const workItemDetailInclude = {
  issue: { include: workItemInclude },
  pullRequest: { include: workItemInclude },
  repository: { select: { enabled: true, mergesEnabledAt: true, name: true, owner: true } },
  transitions: { include: { decision: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.WorkItemInclude;

/** Persisted item with the relations of `workItemListInclude`. */
export type WorkItemListModel = Prisma.WorkItemGetPayload<{ include: typeof workItemListInclude }>;

/** Persisted item with the relations of `workItemDetailInclude`. */
export type WorkItemDetailModel = Prisma.WorkItemGetPayload<{ include: typeof workItemDetailInclude }>;

/** Decisions that are available without agent tasks. */
export const availableDecisions = [
  WorkItemDecisionKind.APPROVE,
  WorkItemDecisionKind.REJECT,
  WorkItemDecisionKind.WITHDRAW,
  WorkItemDecisionKind.RECONSIDER,
  WorkItemDecisionKind.RETRY,
] as const;

/** Decision that is available without agent tasks. */
export type AvailableDecision = (typeof availableDecisions)[number];

/** Decision about exactly the content that the user has seen. */
export class DecideWorkItemDto {
  @ApiProperty({ enum: availableDecisions })
  @IsIn(availableDecisions)
  kind!: AvailableDecision;

  @ApiProperty({ description: 'Fingerprint of the displayed content.', example: 'a'.repeat(64) })
  @Matches(/^[0-9a-f]{64}$/)
  fingerprint!: string;
}

/** Items that are rejected together. */
export class RejectWorkItemsDto {
  @ApiProperty({ format: 'uuid', isArray: true, maxItems: 100, minItems: 1, type: String })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids!: string[];
}

/** Result of rejecting several items. */
export class RejectedWorkItemsDto {
  @ApiProperty({
    description: 'Rejected items. Items that changed or that the caller cannot manage are missing.',
    format: 'uuid',
    isArray: true,
    type: String,
  })
  rejectedIds!: string[];
}

/** Number of visible items per view of the inbox. */
export class WorkItemSummaryDto {
  @ApiProperty() needsDecision!: number;
  @ApiProperty() inProgress!: number;
  @ApiProperty() finished!: number;
}

/** Status change of an item. */
export class WorkItemTransitionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiPropertyOptional({ enum: WorkItemState, nullable: true }) fromState!: WorkItemState | null;
  @ApiProperty({ enum: WorkItemState }) toState!: WorkItemState;
  @ApiPropertyOptional({ description: 'Cause of an automatic change.', enum: WorkItemStateReason, nullable: true })
  reason!: WorkItemStateReason | null;
  @ApiPropertyOptional({ description: 'Null for automatic changes.', enum: WorkItemDecisionKind, nullable: true })
  decision!: WorkItemDecisionKind | null;
  @ApiPropertyOptional({ description: 'User who decided.', nullable: true, type: String }) username!: string | null;
}

/** Issue or pull request with its status in the inbox. */
export class WorkItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: WorkItemKind }) kind!: WorkItemKind;
  @ApiProperty({ enum: WorkItemState }) state!: WorkItemState;
  @ApiPropertyOptional({ enum: WorkItemStateReason, nullable: true }) stateReason!: WorkItemStateReason | null;
  @ApiProperty({ format: 'date-time' }) stateChangedAt!: Date;
  @ApiProperty({ format: 'uuid' }) repositoryId!: string;
  @ApiProperty() repositoryOwner!: string;
  @ApiProperty() repositoryName!: string;
  @ApiProperty() number!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ description: 'Beginning of the description as plain text.' }) excerpt!: string;
  @ApiProperty({ format: 'date-time' }) providerCreatedAt!: Date;
  @ApiPropertyOptional({
    description: 'Package update that decides about this pull request.',
    format: 'uuid',
    nullable: true,
    type: String,
  })
  updateRequestId!: string | null;
  @ApiProperty({ description: 'Decisions that the caller can make now.', enum: availableDecisions, isArray: true })
  decisions!: AvailableDecision[];

  /**
   * Map a persisted item to its list representation.
   *
   * @param model - Persisted item with its issue or pull request.
   * @param decisions - Decisions that the caller can make now.
   * @returns The public representation without the full description.
   */
  static fromModel(model: WorkItemListModel, decisions: AvailableDecision[]): WorkItemDto {
    const subject = model.issue ?? model.pullRequest;
    return {
      decisions,
      excerpt: createMarkdownExcerpt(subject?.body ?? null),
      id: model.id,
      kind: model.kind,
      number: subject?.number ?? '',
      providerCreatedAt: subject?.providerCreatedAt ?? model.createdAt,
      repositoryId: model.repositoryId,
      repositoryName: model.repository.name,
      repositoryOwner: model.repository.owner,
      state: model.state,
      stateChangedAt: model.stateChangedAt,
      stateReason: model.stateReason,
      title: subject?.title ?? '',
      updateRequestId: model.updateRequestId,
    };
  }
}

/** Item with its full content and history. */
export class WorkItemDetailDto extends WorkItemDto {
  @ApiProperty({ description: 'Fingerprint of the displayed content, required for decisions.' }) fingerprint!: string;
  @ApiPropertyOptional({ nullable: true, type: IssueDto }) issue!: IssueDto | null;
  @ApiPropertyOptional({ nullable: true, type: PullRequestDto }) pullRequest!: PullRequestDto | null;
  @ApiProperty({ description: 'Whether the runner merges the pull request after an approval and passed checks.' })
  mergesAfterApproval!: boolean;
  @ApiPropertyOptional({
    description: 'Reason why the pull request cannot be approved at the moment.',
    enum: approvalBlockers,
    nullable: true,
  })
  approvalBlocker!: ApprovalBlocker | null;
  @ApiProperty({ type: [WorkItemTransitionDto] }) history!: WorkItemTransitionDto[];

  /**
   * Map a persisted item with its history to its public representation.
   *
   * @param model - Persisted item with its content and history.
   * @param decisions - Decisions that the caller can make now.
   * @param approvalBlocker - Reason why the pull request cannot be approved, or null.
   * @returns The public representation with the full description.
   * @throws Error - The item has neither an issue nor a pull request.
   */
  static fromDetailModel(
    model: WorkItemDetailModel,
    decisions: AvailableDecision[],
    approvalBlocker: ApprovalBlocker | null,
  ): WorkItemDetailDto {
    return {
      ...WorkItemDto.fromModel(model, decisions),
      approvalBlocker,
      fingerprint: fingerprintWorkItem(model),
      history: model.transitions.map((transition) => ({
        createdAt: transition.createdAt,
        decision: transition.decision?.kind ?? null,
        fromState: transition.fromState,
        id: transition.id,
        reason: transition.reason,
        toState: transition.toState,
        username: transition.decision?.username ?? null,
      })),
      issue: model.issue && IssueDto.fromModel(model.issue, true),
      mergesAfterApproval:
        model.pullRequest !== null && !model.updateRequestId && model.repository.mergesEnabledAt !== null,
      pullRequest: model.pullRequest && PullRequestDto.fromModel(model.pullRequest, true),
    };
  }
}
