import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { Injectable } from '@nestjs/common';

import type { NotificationChannel } from '../../generated/prisma/client.js';
import { CredentialEncryptionService } from '../../security/credential-encryption.service.js';
import { AppriseDeliveryError, toAppriseDeliveryError } from './apprise-delivery-error.js';
import {
  formatNotificationMessage,
  formatNotificationTitle,
  type NotificationChannelAdapter,
  type NotificationContent,
} from './notification-channel-adapter.js';

const execFileAsync = promisify(execFile);

/** Delivers encrypted Apprise notification URLs without exposing them in process arguments. */
@Injectable()
export class AppriseNotificationAdapter implements NotificationChannelAdapter {
  /**
   * Initialize AppriseNotificationAdapter with its required dependencies.
   *
   * @param credentials - Service encrypting and decrypting persisted credentials.
   */
  constructor(private readonly credentials: CredentialEncryptionService) {}

  /**
   * Send one event or digest message through Apprise.
   *
   * @param channel - Persisted notification destination and required transport configuration.
   * @param payload - Notification content shared across delivery transports.
   * @returns A promise that resolves when the operation completes.
   * @throws AppriseDeliveryError - The delivery failed. The error contains a category, but no output of Apprise.
   */
  async send(channel: NotificationChannel, payload: NotificationContent): Promise<void> {
    if (!channel.encryptedUrl) throw new AppriseDeliveryError('INVALID_CONFIGURATION');

    const directory = await mkdtemp(join(tmpdir(), 'ezrepo-apprise-'));
    const configurationPath = join(directory, 'channel.conf');
    try {
      await writeFile(configurationPath, `${this.credentials.decrypt(channel.encryptedUrl)}\n`, { mode: 0o600 });
      await execFileAsync(
        'apprise',
        [
          // Apprise reports the reason of a failure only in its debug output, which must never be stored or logged.
          '-vvv',
          '--config',
          configurationPath,
          '--title',
          formatNotificationTitle(payload),
          '--body',
          formatNotificationMessage(payload),
          '--notification-type',
          this.notificationType(payload),
        ],
        { maxBuffer: 10 * 1024 * 1024, timeout: 30_000 },
      );
    } catch (error) {
      throw toAppriseDeliveryError(error);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  }

  /**
   * Choose the Apprise type that decides about color and icon of the message.
   *
   * @param payload - Digest or single event.
   * @returns The Apprise notification type.
   */
  private notificationType(payload: NotificationContent): 'failure' | 'info' | 'success' | 'warning' {
    if ('events' in payload) return 'info';
    if (payload.eventType.endsWith('ACTION_REQUIRED')) return 'warning';
    return payload.eventType.endsWith('FAILED') ? 'failure' : 'success';
  }
}
