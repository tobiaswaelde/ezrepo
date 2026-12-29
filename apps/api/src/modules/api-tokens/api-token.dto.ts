import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

import { apiTokenPermissions, type ApiTokenPermission } from './api-token-permissions.js';

/** Requested grants for a new token owned by the caller. */
export class CreateApiTokenDto {
  @ApiProperty({ maxLength: 100 })
  @Matches(/\S/)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ enum: apiTokenPermissions, isArray: true, minItems: 1, uniqueItems: true })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(apiTokenPermissions, { each: true })
  permissions!: ApiTokenPermission[];

  @ApiProperty()
  @IsBoolean()
  allRepositories!: boolean;

  @ApiProperty({
    type: [String],
    description: 'Empty for all repositories, otherwise a nonempty list of repository UUIDs.',
  })
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  repositoryIds!: string[];

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  expiresAt?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Required only for runner permissions.',
  })
  @IsOptional()
  @IsUUID()
  runnerId?: string | null;
}

/** Metadata safe to list after creation. */
export class ApiTokenDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ description: 'Name of the owner.' }) username!: string;
  @ApiProperty() name!: string;
  @ApiProperty() tokenPrefix!: string;
  @ApiProperty({ enum: apiTokenPermissions, isArray: true }) permissions!: ApiTokenPermission[];
  @ApiProperty() allRepositories!: boolean;
  @ApiProperty({ type: [String] }) repositoryIds!: string[];
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) runnerId!: string | null;
  @ApiProperty({ nullable: true, type: String }) runnerName!: string | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ type: Date, nullable: true }) expiresAt!: Date | null;
  @ApiProperty({ type: Date, nullable: true }) revokedAt!: Date | null;
  @ApiProperty({ type: Date, nullable: true }) lastUsedAt!: Date | null;
}

/** Only the creation response contains a bearer secret. */
export class CreatedApiTokenDto extends ApiTokenDto {
  @ApiProperty() token!: string;
}
