import { Module } from '@nestjs/common';

import { CaslModule } from '../../casl/casl.module.js';
import { UpdateRequestsModule } from '../update-requests/update-requests.module.js';
import { WorkItemProgressModule } from '../work-item-workflow/work-item-progress.module.js';
import { RunnerApiController } from './runner-api.controller.js';
import { RunnerAuthGuard } from './runner-auth.guard.js';
import { RunnerJobsController } from './runner-jobs.controller.js';
import { RunnerJobsService } from './runner-jobs.service.js';
import { RunnersController } from './runners.controller.js';
import { RunnersService } from './runners.service.js';
import { WorkItemTasksController } from './work-item-tasks.controller.js';
import { WorkItemTasksService } from './work-item-tasks.service.js';

/** Registers runner administration and the token-protected runner API. */
@Module({
  imports: [CaslModule, UpdateRequestsModule, WorkItemProgressModule],
  controllers: [RunnersController, RunnerApiController, RunnerJobsController, WorkItemTasksController],
  providers: [RunnersService, RunnerJobsService, WorkItemTasksService, RunnerAuthGuard],
  exports: [RunnersService, RunnerAuthGuard],
})
export class RunnersModule {}
