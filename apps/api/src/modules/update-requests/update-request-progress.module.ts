import { Module } from '@nestjs/common';

import { JobsModule } from '../../jobs/jobs.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { UpdateRequestAnnouncementService } from './update-request-announcement.service.js';
import { UpdateRequestProgressService } from './update-request-progress.service.js';
import { UpdateRequestsModule } from './update-requests.module.js';

/** Registers the background job that advances update requests from synchronized provider data. */
@Module({
  imports: [JobsModule, NotificationsModule, ProvidersModule, UpdateRequestsModule],
  providers: [UpdateRequestAnnouncementService, UpdateRequestProgressService],
})
export class UpdateRequestProgressModule {}
