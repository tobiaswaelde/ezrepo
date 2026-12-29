import { Module } from '@nestjs/common';

import { CaslModule } from '../../casl/casl.module.js';
import { JobsModule } from '../../jobs/jobs.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { WorkItemCommentsService } from './work-item-comments.service.js';
import { WorkItemDecisionsService } from './work-item-decisions.service.js';
import { WorkItemProgressModule } from './work-item-progress.module.js';
import { WorkItemScheduleService } from './work-item-schedule.service.js';
import { WorkItemsQueryService } from './work-items-query.service.js';
import { WorkItemsController } from './work-items.controller.js';

/** Registers the inbox of issues and pull requests. */
@Module({
  imports: [CaslModule, JobsModule, ProvidersModule, WorkItemProgressModule],
  controllers: [WorkItemsController],
  providers: [WorkItemCommentsService, WorkItemDecisionsService, WorkItemScheduleService, WorkItemsQueryService],
})
export class WorkItemsModule {}
