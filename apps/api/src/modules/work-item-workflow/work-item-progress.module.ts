import { Module } from '@nestjs/common';

import { LabelMirrorService } from './label-mirror.service.js';
import { WorkItemProgressService } from './work-item-progress.service.js';
import { WorkItemTransitionService } from './work-item-transition.service.js';

/** Registers the status changes that the provider synchronization and user decisions share. */
@Module({
  providers: [LabelMirrorService, WorkItemProgressService, WorkItemTransitionService],
  exports: [WorkItemProgressService, WorkItemTransitionService],
})
export class WorkItemProgressModule {}
