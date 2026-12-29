import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, Max, Min } from 'class-validator';

import { UserGuideStatus } from '../../../generated/prisma/client.js';

/** Largest number that the database stores as version. */
const maximumVersion = 2_147_483_647;

/** Result of a guide that the current user finished or skipped. */
export class GuideStateDto {
  @ApiProperty({ example: 'dashboard' })
  key!: string;

  @ApiProperty({ description: 'Highest version of the guide that the user played.', minimum: 1 })
  version!: number;

  @ApiProperty({ enum: UserGuideStatus, enumName: 'UserGuideStatus' })
  status!: UserGuideStatus;
}

/** Guides of the current user. */
export class GuidesDto {
  @ApiProperty({ description: 'Whether guides start by themselves on the first visit of a page.' })
  autoStart!: boolean;

  @ApiProperty({ description: 'Guides that the user finished or skipped.', type: [GuideStateDto] })
  states!: GuideStateDto[];
}

/** Result of playing a guide. */
export class SaveGuideStateDto {
  @IsInt()
  @Min(1)
  @Max(maximumVersion)
  @ApiProperty({ maximum: maximumVersion, minimum: 1 })
  version!: number;

  @IsEnum(UserGuideStatus)
  @ApiProperty({ enum: UserGuideStatus, enumName: 'UserGuideStatus' })
  status!: UserGuideStatus;
}

/** Preference of the current user for the automatic start. */
export class UpdateGuidesDto {
  @IsBoolean()
  @ApiProperty()
  autoStart!: boolean;
}
