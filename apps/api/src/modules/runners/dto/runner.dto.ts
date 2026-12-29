import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

import type { ProviderType, Runner } from '../../../generated/prisma/client.js';

/** Persisted runner with the display data of its assigned repositories. */
export type RunnerModel = Runner & {
  repositories: Array<{ repairRules: string[]; repository: { id: string; name: string; owner: string } }>;
};

/** Validated request for registering an external runner. */
export class CreateRunnerDto {
  @ApiProperty({ maxLength: 100, minLength: 1 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ description: 'Repositories the runner may access.', format: 'uuid', isArray: true, type: String })
  @IsArray()
  @ArrayMaxSize(1_000)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  repositoryIds!: string[];
}

/** Validated request for renaming a runner or replacing its repositories. */
export class UpdateRunnerDto {
  @ApiPropertyOptional({ maxLength: 100, minLength: 1 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ format: 'uuid', isArray: true, type: String })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1_000)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  repositoryIds?: string[];
}

/** Repository assigned to a runner, with the names of its configured repair rules. */
export class AssignedRepositoryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() owner!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: [String] }) repairRules!: string[];
}

/** Safe runner metadata that never contains the token or its hash. */
export class RunnerDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) tokenPrefix!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiPropertyOptional({ format: 'date-time', nullable: true }) lastSeenAt!: Date | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true }) revokedAt!: Date | null;
  @ApiProperty({ type: [AssignedRepositoryDto] }) repositories!: AssignedRepositoryDto[];

  /**
   * Map a persisted runner without exposing its token hash.
   *
   * @param model - Loaded runner with its assigned repositories.
   * @returns The public runner representation.
   */
  static fromModel(model: RunnerModel): RunnerDto {
    return {
      createdAt: model.createdAt,
      id: model.id,
      lastSeenAt: model.lastSeenAt,
      name: model.name,
      repositories: model.repositories.map(({ repairRules, repository }) => ({ ...repository, repairRules })),
      revokedAt: model.revokedAt,
      tokenPrefix: model.tokenPrefix,
    };
  }
}

/** One-time creation response containing the new runner token. */
export class CreatedRunnerDto extends RunnerDto {
  @ApiProperty() token!: string;
}

/** Repository identity that a runner matches against its own allowlist. */
export class RunnerRepositoryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() providerType!: ProviderType;
  @ApiPropertyOptional({ nullable: true }) baseUrl!: string | null;
  @ApiProperty() owner!: string;
  @ApiProperty() name!: string;
}
