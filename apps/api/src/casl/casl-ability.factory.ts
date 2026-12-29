import { AbilityBuilder } from '@casl/ability';
import { Injectable } from '@nestjs/common';

import type { ApiTokenPermission } from '../modules/api-tokens/api-token-permissions.js';
import type { AuthenticatedUser } from '../modules/auth/types.js';
import { CaslAction } from './casl-action.js';
import { createPrismaAbility } from './casl-prisma.js';
import { CaslSubject } from './casl-subject.js';
import type { AppAbility, RepositoryAccess } from './types.js';

/** Builds the authorization ability used to protect repository-scoped data. */
@Injectable()
export class CaslAbilityFactory {
  /**
   * Grant only selected reads within the owner's current repository scope.
   *
   * @param permissions - Explicit grants of the token.
   * @param repositoryIds - Visible repositories intersected with the token and runner assignments.
   * @param alertRepositoryIds - Subset where the owner can read security alerts.
   * @returns A read-only ability without administration or decision rights.
   */
  createForApiToken(
    permissions: readonly ApiTokenPermission[],
    repositoryIds: string[],
    alertRepositoryIds: string[],
  ): AppAbility {
    const { build, can } = new AbilityBuilder<AppAbility>(createPrismaAbility);
    const scope = { repositoryId: { in: repositoryIds } };
    if (permissions.includes('repositories:read'))
      can(CaslAction.Read, CaslSubject.Repository, { id: scope.repositoryId });
    if (permissions.includes('workflow-runs:read')) can(CaslAction.Read, CaslSubject.WorkflowRun, scope);
    if (permissions.includes('work-items:read')) {
      can(CaslAction.Read, CaslSubject.Issue, scope);
      can(CaslAction.Read, CaslSubject.PullRequest, scope);
      can(CaslAction.Read, CaslSubject.WorkItem, scope);
    }
    if (permissions.includes('packages:read')) {
      can(CaslAction.Read, CaslSubject.PackageUpdate, scope);
      can(CaslAction.Read, CaslSubject.UpdateRequest, scope);
    }
    if (permissions.includes('security-alerts:read'))
      can(CaslAction.Read, CaslSubject.SecurityAlert, { repositoryId: { in: alertRepositoryIds } });
    return build();
  }

  /**
   * Create an ability for one authenticated user and their repository memberships.
   *
   * A global manager role grants configuration access only where a corresponding
   * manager membership also exists. This keeps system-wide and repository-level
   * authorization scopes explicit. Requests with an API token always use the
   * reduced ability of the token.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @param memberships - Current repository assignments used to restrict access.
   * @returns The CASL ability for the user role and current repository assignments.
   */
  createForUser(user: AuthenticatedUser, memberships: RepositoryAccess[]): AppAbility {
    if (user.apiToken) return user.apiToken.ability;
    const { build, can } = new AbilityBuilder<AppAbility>(createPrismaAbility);

    if (user.role === 'SYSTEM_ADMIN') {
      can(CaslAction.Manage, CaslSubject.All);
      return build();
    }

    const repositoryIds = memberships.map(({ repositoryId }) => repositoryId);
    can(CaslAction.Read, CaslSubject.NotificationChannel);
    if (repositoryIds.length === 0) {
      can(CaslAction.Read, CaslSubject.Repository, { id: { in: [] } });
      can(CaslAction.Read, CaslSubject.WorkflowRun, { repositoryId: { in: [] } });
      can(CaslAction.Read, CaslSubject.Issue, { repositoryId: { in: [] } });
      can(CaslAction.Read, CaslSubject.PullRequest, { repositoryId: { in: [] } });
      can(CaslAction.Read, CaslSubject.SecurityAlert, { repositoryId: { in: [] } });
      can(CaslAction.Read, CaslSubject.PackageUpdate, { repositoryId: { in: [] } });
      can(CaslAction.Read, CaslSubject.UpdateRequest, { repositoryId: { in: [] } });
      can(CaslAction.Read, CaslSubject.WorkItem, { repositoryId: { in: [] } });
      return build();
    }

    can(CaslAction.Read, CaslSubject.Repository, { id: { in: repositoryIds } });
    can(CaslAction.Read, CaslSubject.WorkflowRun, { repositoryId: { in: repositoryIds } });
    can(CaslAction.Read, CaslSubject.Issue, { repositoryId: { in: repositoryIds } });
    can(CaslAction.Read, CaslSubject.PullRequest, { repositoryId: { in: repositoryIds } });
    can(CaslAction.Read, CaslSubject.PackageUpdate, { repositoryId: { in: repositoryIds } });
    can(CaslAction.Read, CaslSubject.UpdateRequest, { repositoryId: { in: repositoryIds } });
    can(CaslAction.Read, CaslSubject.WorkItem, { repositoryId: { in: repositoryIds } });

    if (user.role === 'MANAGER') {
      const managedRepositoryIds = memberships
        .filter(({ role }) => role === 'MANAGER')
        .map(({ repositoryId }) => repositoryId);

      if (managedRepositoryIds.length > 0) {
        can(CaslAction.Update, CaslSubject.Repository, { id: { in: managedRepositoryIds } });
        can(CaslAction.Read, CaslSubject.SecurityAlert, { repositoryId: { in: managedRepositoryIds } });
        can(CaslAction.Update, CaslSubject.UpdateRequest, { repositoryId: { in: managedRepositoryIds } });
        can(CaslAction.Update, CaslSubject.WorkItem, { repositoryId: { in: managedRepositoryIds } });
      }
    }

    return build();
  }
}
