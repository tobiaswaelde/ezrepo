import type { GuideDefinition } from '~/guides/types';
import type { AuthenticatedUser } from '~/types/api/auth';
import type { GuideState } from '~/types/api/guides';

import { canOpenPage, hasAccess } from './access';

type UserRole = AuthenticatedUser['role'];

/** What the help window shows for a guide. */
export type GuideStatus = 'finished' | 'new' | 'skipped' | 'updated';

/** Tell whether an address belongs to the page of a guide. */
export function matchesGuide(guide: Pick<GuideDefinition, 'route'>, path: string): boolean {
  const pattern = guide.route.replace(/\/:\w+\?/gu, '(?:/[^/]+)?').replace(/:\w+/gu, '[^/]+');
  return new RegExp(`^${pattern}/?$`, 'u').test(path);
}

/** Tell whether a guide explains one entry, for example one repository. */
export function needsEntry(guide: Pick<GuideDefinition, 'route'>): boolean {
  return /:\w+(?!\w|\?)/u.test(guide.route);
}

/**
 * Return the address of a guide.
 *
 * @param guide - Guide to open.
 * @param entryId - Entry for a page that needs one.
 * @returns The address of the page.
 */
export function getGuidePath(guide: Pick<GuideDefinition, 'route'>, entryId = ''): string {
  return guide.route.replace(/\/:\w+\?/gu, '').replace(/:\w+/gu, encodeURIComponent(entryId)) || '/';
}

/** Return the guides whose page a role can open, without the steps for functions that it cannot use. */
export function getAccessibleGuides(guides: readonly GuideDefinition[], role: UserRole | undefined): GuideDefinition[] {
  return guides
    .filter((guide) => canOpenPage(role, getGuidePath(guide, 'id')))
    .map((guide) => ({
      ...guide,
      steps: guide.steps.filter(({ access }) => hasAccess(role, access ?? 'SIGNED_IN')),
    }));
}

/** Describe the last result of a guide. A higher version marks it as updated. */
export function getGuideStatus(guide: GuideDefinition, state: GuideState | undefined): GuideStatus {
  if (!state) return 'new';
  if (state.version < guide.version) return 'updated';
  return state.status === 'COMPLETED' ? 'finished' : 'skipped';
}
