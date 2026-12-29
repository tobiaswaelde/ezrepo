import type { SchemaState, SchemaStateService } from '../modules/health/schema-state.service.js';
import { isJobExecutionEnabled, JobRunnerService } from './job-runner.service.js';

jest.mock('../config/env.js', () => ({ ENV: { SCHEDULER_ENABLED: true, isTest: false } }));

describe('isJobExecutionEnabled', () => {
  it('disables jobs during tests even when scheduling is enabled', () => {
    expect(isJobExecutionEnabled({ SCHEDULER_ENABLED: true, isTest: true })).toBe(false);
  });

  it('requires explicit scheduler enablement outside tests', () => {
    expect(isJobExecutionEnabled({ SCHEDULER_ENABLED: false, isTest: false })).toBe(false);
    expect(isJobExecutionEnabled({ SCHEDULER_ENABLED: true, isTest: false })).toBe(true);
  });
});

describe('JobRunnerService', () => {
  it.each<[SchemaState, number]>([
    ['ok', 1],
    ['unknown', 1],
    ['outdated', 0],
  ])('with the schema state %s runs the job %i times', async (state, runs) => {
    const jobs = new JobRunnerService({ getState: async () => state } as SchemaStateService);
    const callback = jest.fn(async () => undefined);

    await expect(jobs.run('test', callback)).resolves.toBe(runs === 1);

    expect(callback).toHaveBeenCalledTimes(runs);
  });
});
