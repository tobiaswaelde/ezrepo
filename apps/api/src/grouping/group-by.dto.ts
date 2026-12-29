import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Allow,
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Request for one level of groups. Deeper levels repeat the request with the parent value in `where`. */
export class GroupByQueryDto {
  @ApiProperty({ description: 'Name of one supported grouping field.', isArray: true, type: String })
  @Transform(({ value }: { value: unknown }) => (Array.isArray(value) ? (value as unknown[]) : [value]))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1)
  @IsString({ each: true })
  by!: string[];

  @ApiPropertyOptional({ description: 'Condition as JSON. It accepts the same fields as the list.', type: String })
  @Allow()
  where?: unknown;

  @ApiPropertyOptional({ description: 'Case-insensitive text search of the list.', maxLength: 1024 })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  @ApiPropertyOptional({
    description: 'Order by the grouping field or by `_count[_all]`, each `asc` or `desc`.',
    type: 'object',
    additionalProperties: true,
  })
  @IsOptional()
  @IsObject()
  orderBy?: Record<string, unknown>;

  @ApiPropertyOptional({ default: 25, maximum: 1001, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1001)
  take?: number;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  skip?: number;

  @ApiPropertyOptional({ description: 'Accepted for Query Kit clients. Groups always contain `_count._all`.' })
  @IsOptional()
  @IsObject()
  _count?: Record<string, unknown>;
}

/** Groups of one level with the readable names of related records. */
export class GroupByResultDto {
  @ApiProperty({
    description: 'Group value under the name of the grouping field, and its number of entries in `_count._all`.',
    example: [{ _count: { _all: 12 }, state: 'OPEN' }],
    items: { additionalProperties: true, type: 'object' },
    type: 'array',
  })
  items!: Record<string, unknown>[];

  @ApiPropertyOptional({
    additionalProperties: { additionalProperties: { type: 'string' }, type: 'object' },
    description: 'Names by grouping field and identifier. Only for groups of related records.',
    type: 'object',
  })
  labels?: Record<string, Record<string, string>>;
}
