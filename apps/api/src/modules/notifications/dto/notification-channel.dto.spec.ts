import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import {
  CreateNotificationChannelDto,
  NotificationChannelDto,
  UpdateNotificationChannelDto,
} from './notification-channel.dto.js';

const eventSubscriptions = [{ eventType: 'ISSUE_OPENED' }];

/** Return the names of invalid properties for one update payload. */
async function invalidUpdateFields(input: object): Promise<string[]> {
  return (await validate(plainToInstance(UpdateNotificationChannelDto, input))).map(({ property }) => property);
}

describe('Notification channel delivery settings', () => {
  it.each(['IMMEDIATE', 'HOURLY', 'DAILY'])('accepts the %s delivery mode', async (deliveryMode) => {
    const input = plainToInstance(CreateNotificationChannelDto, { deliveryMode, eventSubscriptions, name: 'On-call' });
    expect(await validate(input)).toEqual([]);
  });

  it('accepts omitted settings and a disabled urgent threshold', async () => {
    expect(await invalidUpdateFields({})).toEqual([]);
    expect(await invalidUpdateFields({ urgentSeverity: null })).toEqual([]);
    expect(await invalidUpdateFields({ urgentSeverity: 'MEDIUM' })).toEqual([]);
  });

  it('rejects unknown modes, a null mode, and severities that are not selectable', async () => {
    expect(await invalidUpdateFields({ deliveryMode: 'WEEKLY' })).toEqual(['deliveryMode']);
    expect(await invalidUpdateFields({ deliveryMode: null })).toEqual(['deliveryMode']);
    expect(await invalidUpdateFields({ urgentSeverity: 'UNKNOWN' })).toEqual(['urgentSeverity']);
  });

  it('exposes the delivery settings without the encrypted destination', () => {
    const dto = NotificationChannelDto.fromModel(
      {
        deliveryMode: 'HOURLY',
        encryptedUrl: 'encrypted-url',
        eventSubscriptions: [],
        recipients: [],
        urgentSeverity: 'CRITICAL',
      } as never,
      false,
    );
    expect(dto).toMatchObject({ deliveryMode: 'HOURLY', urgentSeverity: 'CRITICAL' });
    expect(JSON.stringify(dto)).not.toContain('encrypted-url');
  });
});
