import { ApiProperty } from '@nestjs/swagger';

/** Finished steps of the first setup. It never contains a secret. */
export class SetupProgressDto {
  @ApiProperty({ description: 'At least one enabled provider account exists.' })
  providerAccount!: boolean;

  @ApiProperty({ description: 'At least one enabled repository exists.' })
  repository!: boolean;

  @ApiProperty({ description: 'At least one enabled repository has a webhook secret.' })
  webhookConfigured!: boolean;

  @ApiProperty({ description: 'At least one enabled repository received a webhook delivery.' })
  webhookReceived!: boolean;

  @ApiProperty({
    description: 'Enabled repository whose webhook is the next step.',
    format: 'uuid',
    nullable: true,
    type: String,
  })
  targetRepositoryId!: string | null;
}
