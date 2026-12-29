import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

import { GroupByQueryDto } from '../../grouping/group-by.dto.js';

/** Request for groups of issues or pull requests with the label filter of their lists. */
export class WorkItemGroupByQueryDto extends GroupByQueryDto {
  @ApiPropertyOptional({
    description: 'Repeated label names; every selected label must be present.',
    isArray: true,
    type: String,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(255, { each: true })
  @Transform(({ value }: { value: unknown }) => (Array.isArray(value) ? (value as unknown[]) : [value]))
  labels?: string[];
}
