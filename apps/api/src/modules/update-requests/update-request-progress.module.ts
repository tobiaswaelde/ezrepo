import { Module } from '@nestjs/common';

import { JobsModule } from '../../jobs/jobs.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { UpdateRequestProgressService } from './update-request-progress.service.js';
import { UpdateRequestsModule } from './update-requests.module.js';

/** Registers the background job that advances update requests from synchronized provider data. */
@Module({
  imports: [JobsModule, ProvidersModule, UpdateRequestsModule],
  providers: [UpdateRequestProgressService],
})
export class UpdateRequestProgressModule {}
