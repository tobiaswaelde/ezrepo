import { CaslAbilityFactory } from './casl-ability.factory.js';
import { CaslAction } from './casl-action.js';
import { createAccessibleWhere } from './casl-prisma.js';
import { CaslSubject } from './casl-subject.js';
import type { AppAbility } from './types.js';

describe('CASL Prisma integration', () => {
  it('converts a repository ability into a database where restriction', () => {
    const ability = new CaslAbilityFactory().createForUser(
      { authProvider: 'LOCAL' as const, id: 'viewer', role: 'VIEWER', username: 'viewer' },
      [{ repositoryId: 'repository-a', role: 'VIEWER' }],
    );
    const accessibleWhere = createAccessibleWhere<AppAbility, CaslSubject.Repository, CaslAction>({
      action: CaslAction.Read,
    });

    expect(accessibleWhere(ability, CaslSubject.Repository)).toEqual({
      OR: [{ id: { in: ['repository-a'] } }],
    });
  });

  it('never matches records of a subject that the caller may not read', () => {
    const ability = new CaslAbilityFactory().createForUser(
      { authProvider: 'LOCAL' as const, id: 'manager', role: 'MANAGER', username: 'manager' },
      [{ repositoryId: 'repository-a', role: 'MANAGER' }],
    );
    const accessibleWhere = createAccessibleWhere<AppAbility, CaslSubject.NotificationDelivery, CaslAction>({
      action: CaslAction.Read,
    });

    expect(accessibleWhere(ability, CaslSubject.NotificationDelivery)).toEqual({ id: { in: [] } });
  });
});
