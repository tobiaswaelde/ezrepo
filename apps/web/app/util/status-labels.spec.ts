import { describe, expect, it } from 'vitest';

import { applicationSettingsSchema, type StatusLabels } from '../types/api/resources';

import { findStatusLabelProblem } from './status-labels';

const names: StatusLabels = {
  APPROVED: 'ezrepo-approved',
  DONE: 'ezrepo-done',
  FAILED: 'ezrepo-failed',
  IN_PROGRESS: 'ezrepo-in-progress',
  IN_REVIEW: 'ezrepo-in-review',
  NEW: '',
  PLANNED: 'ezrepo-planned',
  REJECTED: 'ezrepo-rejected',
};

describe('findStatusLabelProblem', () => {
  it.each([
    [{}, undefined],
    [{ APPROVED: '', NEW: '' }, undefined],
    [{ APPROVED: 'a'.repeat(50) }, undefined],
    [{ APPROVED: 'a'.repeat(51) }, 'length'],
    [{ APPROVED: 'one,two' }, 'comma'],
    [{ APPROVED: ' EZREPO-DONE ' }, 'duplicate'],
  ] satisfies Array<[Partial<StatusLabels>, string | undefined]>)('checks %j', (changes, problem) => {
    const statusLabels = { ...names, ...changes };
    expect(findStatusLabelProblem(statusLabels, 'APPROVED')).toBe(problem);
    expect(applicationSettingsSchema.shape.statusLabels.safeParse(statusLabels).success).toBe(problem === undefined);
  });
});
