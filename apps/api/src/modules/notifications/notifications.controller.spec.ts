import type { AuthenticatedUser } from '../auth/types.js';
import type { CreateNotificationChannelDto, NotificationChannelWithRelations } from './dto/notification-channel.dto.js';
import type { NotificationChannelsQueryService } from './notification-query.service.js';
import { NotificationsController } from './notifications.controller.js';
import type { NotificationsService } from './notifications.service.js';

const administrator: AuthenticatedUser = {
  authProvider: 'LOCAL',
  id: 'administrator',
  role: 'SYSTEM_ADMIN',
  username: 'administrator',
};
const viewer: AuthenticatedUser = { authProvider: 'LOCAL', id: 'viewer', role: 'VIEWER', username: 'viewer' };
const channel = {
  eventSubscriptions: [],
  id: 'channel',
  recipients: [],
} as unknown as NotificationChannelWithRelations;

describe('NotificationsController', () => {
  const controller = new NotificationsController(
    {
      createChannel: jest.fn().mockResolvedValue(channel),
      listChannels: jest.fn().mockResolvedValue([channel]),
      updateChannel: jest.fn().mockResolvedValue(channel),
    } as unknown as NotificationsService,
    {} as NotificationChannelsQueryService,
  );

  it('reports the permission to manage a channel after creating, updating, and listing it', async () => {
    const request = { user: administrator };

    expect((await controller.create(request, {} as CreateNotificationChannelDto)).canManage).toBe(true);
    expect((await controller.update(request, 'channel', {})).canManage).toBe(true);
    expect((await controller.list(request)).map(({ canManage }) => canManage)).toEqual([true]);
  });

  it('reports that other users cannot manage a channel', async () => {
    expect((await controller.list({ user: viewer })).map(({ canManage }) => canManage)).toEqual([false]);
  });
});
