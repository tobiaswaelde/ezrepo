import { ForbiddenException } from '@nestjs/common';

import { SetupProgressController } from './setup-progress.controller.js';

describe('SetupProgressController', () => {
  const service = { get: jest.fn().mockResolvedValue({ repository: true }) };
  const controller = new SetupProgressController(service as never);

  it.each(['VIEWER', 'MANAGER'])('refuses the role %s', (role) => {
    expect(() => controller.get({ user: { role } } as never)).toThrow(ForbiddenException);
    expect(service.get).not.toHaveBeenCalled();
  });

  it('returns the progress to a system administrator', async () => {
    await expect(controller.get({ user: { role: 'SYSTEM_ADMIN' } } as never)).resolves.toEqual({ repository: true });
  });
});
