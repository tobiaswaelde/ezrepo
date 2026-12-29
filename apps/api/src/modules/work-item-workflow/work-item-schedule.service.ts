import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { JobRunnerService } from '../../jobs/job-runner.service.js';
import { WorkItemProgressService } from './work-item-progress.service.js';

/** Runs the status changes that do not depend on a synchronization. */
@Injectable()
export class WorkItemScheduleService {
  private running = false;

  /**
   * Initialize WorkItemScheduleService with its required dependencies.
   *
   * @param jobs - Runner that skips background jobs while scheduling is disabled.
   * @param progress - Service returning items without a valid approval to the inbox.
   */
  constructor(
    private readonly jobs: JobRunnerService,
    private readonly progress: WorkItemProgressService,
  ) {}

  /**
   * Withdraw approvals of users without access, unless the previous run is still working.
   *
   * @returns A promise that resolves when the operation completes.
   */
  @Interval(60_000)
  async schedule(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.jobs.run('work-items', () => this.progress.revokeWithoutAccess());
    } finally {
      this.running = false;
    }
  }
}
