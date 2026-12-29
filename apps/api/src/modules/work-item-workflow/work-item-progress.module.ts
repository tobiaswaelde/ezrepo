import { Module } from '@nestjs/common';

import { WorkItemProgressService } from './work-item-progress.service.js';
import { WorkItemTransitionService } from './work-item-transition.service.js';

/** Registers the status changes that the provider synchronization and user decisions share. */
@Module({
  providers: [WorkItemProgressService, WorkItemTransitionService],
  exports: [WorkItemProgressService, WorkItemTransitionService],
})
export class WorkItemProgressModule {}
