import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { DefaultDateTimeFormat } from '../../../generated/prisma/client.js';
import { resolveStatusLabels } from '../status-labels.js';
import { UpdateApplicationSettingsDto } from './application-settings.dto.js';
import { StatusLabelsDto } from './status-labels.dto.js';

/** Build valid label names with individual changes. */
function labels(changes: Record<string, unknown> = {}): StatusLabelsDto {
  return plainToInstance(StatusLabelsDto, { ...resolveStatusLabels({}), ...changes });
}

describe('UpdateApplicationSettingsDto', () => {
  it('accepts a supported date format and bounded whole-day retention', async () => {
    const input = Object.assign(new UpdateApplicationSettingsDto(), {
      dateTimeFormat: DefaultDateTimeFormat.ISO,
      issueRetentionDays: 3650,
      pullRequestRetentionDays: 1,
      statusLabels: labels(),
      workflowRunRetentionDays: 3650,
    });

    await expect(validate(input)).resolves.toHaveLength(0);
  });

  it('rejects unsupported formats and invalid retention periods', async () => {
    const input = Object.assign(new UpdateApplicationSettingsDto(), {
      dateTimeFormat: 'CUSTOM',
      issueRetentionDays: 0,
      pullRequestRetentionDays: 3651,
      statusLabels: labels(),
      workflowRunRetentionDays: 0.5,
    });

    const errors = await validate(input);
    expect(errors.map((error) => error.property)).toEqual([
      'dateTimeFormat',
      'issueRetentionDays',
      'pullRequestRetentionDays',
      'workflowRunRetentionDays',
    ]);
  });

  it.each([
    [{ APPROVED: ' my label ', DONE: '', NEW: '' }, []],
    [{ APPROVED: 'a'.repeat(50) }, []],
    [{ APPROVED: 'a'.repeat(51) }, ['APPROVED']],
    [{ APPROVED: 'one,two' }, ['APPROVED']],
    [{ APPROVED: 'Same', DONE: 'same ' }, ['APPROVED', 'DONE']],
    [{ APPROVED: undefined }, ['APPROVED']],
    [{ APPROVED: 7 }, ['APPROVED']],
  ])('validates the label names %j', async (changes, invalid) => {
    const errors = await validate(labels(changes));
    expect(errors.map(({ property }) => property).sort()).toEqual(invalid);
  });
});
