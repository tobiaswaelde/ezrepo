import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { WorkItemActorDto } from '../../work-items/dto.js';

const commentStates = ['AVAILABLE', 'UNSUPPORTED', 'RATE_LIMITED', 'UNAVAILABLE'] as const;

/** Whether the provider returned the comments. */
export type WorkItemCommentsState = (typeof commentStates)[number];

/** Comment read from the provider. */
export class WorkItemCommentDto {
  @ApiProperty({ description: 'Identifier at the provider.' }) id!: string;
  @ApiPropertyOptional({ nullable: true, type: WorkItemActorDto }) author!: WorkItemActorDto | null;
  @ApiProperty() body!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ format: 'uri' }) url!: string;
}

/** Comments of an item, or the reason why they cannot be shown. */
export class WorkItemCommentsDto {
  @ApiProperty({ enum: commentStates }) state!: WorkItemCommentsState;
  @ApiProperty({ type: [WorkItemCommentDto] }) comments!: WorkItemCommentDto[];
  @ApiProperty({ description: 'Whether further comments exist at the provider.' }) truncated!: boolean;
}
