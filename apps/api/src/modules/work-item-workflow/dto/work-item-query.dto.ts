import { ApiPropertyOptional } from '@nestjs/swagger';
import { QueryDTO } from '@querry-kit/nest';
import { IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';

import { WorkItemKind } from '../../../generated/prisma/client.js';
import { type WorkItemView, workItemViews } from '../work-item-view.js';
import type { WorkItemTypeMap } from '../work-items-query.service.js';

/** Paginated work-item query for one view of the inbox. */
export class WorkItemQueryDto extends QueryDTO<WorkItemTypeMap> {
  @ApiPropertyOptional({ description: 'All items when omitted.', enum: workItemViews })
  @IsOptional()
  @IsIn(workItemViews)
  view?: WorkItemView;

  @ApiPropertyOptional({ enum: WorkItemKind })
  @IsOptional()
  @IsEnum(WorkItemKind)
  kind?: WorkItemKind;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  repositoryId?: string;
}
