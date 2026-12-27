import { NotificationDeliveryDto, type DeliveryHistoryModel } from './notification-delivery.dto.js';

describe('NotificationDeliveryDto', () => {
  it('exposes the digest time and the security alert of a delivery', () => {
    const dueAt = new Date('2026-12-27T11:00:00.000Z');
    const model = {
      attempts: [],
      dueAt,
      notificationChannel: { id: 'channel-1', name: 'Operations', type: 'NTFY' },
      securityAlert: {
        id: 'alert-1',
        kind: 'DEPENDENCY',
        providerUrl: 'https://example.test/alerts/1',
        title: 'Vulnerable package',
      },
    } as unknown as DeliveryHistoryModel;

    expect(NotificationDeliveryDto.fromModel(model)).toMatchObject({
      dueAt,
      subjectKind: 'SECURITY_ALERT',
      subjectTitle: 'Vulnerable package',
      subjectUrl: 'https://example.test/alerts/1',
    });
  });
});
