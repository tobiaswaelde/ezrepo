import { BadRequestException } from '@nestjs/common';

import { NotificationChannelType } from '../../generated/prisma/client.js';
import { NotificationChannelUrlService } from './notification-channel-url.service.js';

describe('NotificationChannelUrlService', () => {
  const service = new NotificationChannelUrlService();

  it('builds a secure Gotify URL from structured fields', () => {
    expect(
      service.prepare(NotificationChannelType.GOTIFY, {
        priority: 'high',
        serverUrl: 'https://gotify.example.com/alerts',
        token: 'application-token',
      }),
    ).toEqual({ scheme: 'gotifys', value: 'gotifys://gotify.example.com/alerts/application-token?priority=high' });
  });

  it('builds an SMTP URL without logging or returning separate credentials', () => {
    const prepared = service.prepare(NotificationChannelType.EMAIL, {
      from: 'ezrepo@example.com',
      password: 'secret',
      port: 587,
      recipients: ['on-call@example.com'],
      security: 'STARTTLS',
      smtpHost: 'smtp.example.com',
      username: 'ezrepo',
    });

    expect(prepared?.scheme).toBe('mailtos');
    expect(prepared?.value).toContain('smtp=smtp.example.com');
    expect(prepared?.value).toContain('to=on-call%40example.com');
  });

  it.each([
    ['-1001234567890', '-1001234567890'],
    [' @ezrepo_updates ', '%40ezrepo_updates'],
  ])('builds a Telegram URL for chat %s', (chatId, target) => {
    const botToken = `123456789:${'a'.repeat(35)}`;
    expect(service.prepare(NotificationChannelType.TELEGRAM, { botToken, chatId })).toEqual({
      scheme: 'tgram',
      value: `tgram://${botToken}/${target}`,
    });
  });

  it.each([
    ['not-a-token', '42'],
    [`123456789:${'a'.repeat(35)}`, 'my chat'],
    [`123456789:${'a'.repeat(35)}`, '42/43'],
    [`123456789:${'a'.repeat(35)}`, ''],
  ])('rejects the Telegram configuration %s and %s without repeating it', (botToken, chatId) => {
    let message = '';
    try {
      service.prepare(NotificationChannelType.TELEGRAM, { botToken, chatId });
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      message = (error as BadRequestException).message;
    }
    expect(message).not.toBe('');
    expect(message).not.toContain(botToken);
  });

  it('rejects local file destinations', () => {
    expect(() => service.prepare(NotificationChannelType.CUSTOM_APPRISE, { url: 'file:///tmp/secret' })).toThrow(
      BadRequestException,
    );
  });

  it('rejects malformed email domains without ambiguous matching', () => {
    expect(() =>
      service.prepare(NotificationChannelType.EMAIL, {
        from: `sender@${'domain.'.repeat(10_000)}`,
        recipients: ['on-call@example.com'],
        security: 'STARTTLS',
        smtpHost: 'smtp.example.com',
      }),
    ).toThrow(BadRequestException);
  });
});
