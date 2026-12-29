import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';

import { HealthModule } from '../modules/health/health.module.js';
import { JobRunnerService } from './job-runner.service.js';
import { WorkflowRunRetentionService } from './workflow-run-retention.service.js';

@Module({
  imports: [HealthModule, ScheduleModule.forRoot()],
  providers: [JobRunnerService, WorkflowRunRetentionService],
  exports: [JobRunnerService, WorkflowRunRetentionService],
})
export class JobsModule {}
