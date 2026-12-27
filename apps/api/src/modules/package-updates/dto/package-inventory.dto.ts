import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const updateTypes = ['major', 'minor', 'patch'] as const;

/** One available package version reported by a runner. */
export class InventoryUpdateDto {
  @ApiProperty({ example: 'npm' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  manager!: string;

  @ApiProperty({ example: 'apps/web/package.json' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  manifest!: string;

  @ApiProperty({ example: 'nuxt' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  packageName!: string;

  @ApiProperty({ example: '4.6.3' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentVersion!: string;

  @ApiProperty({ example: '4.6.4' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  newVersion!: string;

  @ApiProperty({ enum: updateTypes })
  @IsIn(updateTypes)
  updateType!: (typeof updateTypes)[number];

  @ApiProperty({ example: 'renovate/nuxt-4.x' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  engineBranch!: string;
}

/** Complete package inventory of one repository; it replaces the previous one. */
export class PackageInventoryDto {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601({ strict: true })
  capturedAt!: string;

  @ApiProperty({ example: 'b5ab70aeb9274603c505be0f7f0f8813ca90a7ab' })
  @Matches(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/)
  commitSha!: string;

  @ApiProperty({ description: 'Names of the configured repair rules in execution order.', type: [String] })
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @Matches(/^[a-z0-9][a-z0-9-]{0,63}$/, { each: true })
  repairRules!: string[];

  @ApiProperty({ type: [InventoryUpdateDto] })
  @IsArray()
  @ArrayMaxSize(3_000)
  @ValidateNested({ each: true })
  @Type(() => InventoryUpdateDto)
  updates!: InventoryUpdateDto[];
}
