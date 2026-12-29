import { ENV } from '../../config/env.js';
import type { PackageUpdate, UpdateRequest, UpdateRequestItem, WorkItem } from '../../generated/prisma/client.js';

/**
 * Describe an available package update as the subject of a notification.
 *
 * @param update - Package, versions, and repository of the update.
 * @returns The title with both versions and the link to the updates of the repository.
 */
export function packageUpdateSubject(
  update: Pick<PackageUpdate, 'currentVersion' | 'newVersion' | 'packageName' | 'repositoryId'>,
): { title: string; url: string } {
  const url = new URL('/updates', ENV.PUBLIC_URL);
  url.searchParams.set('repositoryId', update.repositoryId);
  return { title: `${update.packageName} ${update.currentVersion} → ${update.newVersion}`, url: url.toString() };
}

/**
 * Describe an approved update or bundle as the subject of a notification.
 *
 * @param request - Request with its exact version changes.
 * @returns The title of the update and the link to its page.
 */
export function updateRequestSubject(
  request: Pick<UpdateRequest, 'id'> & {
    items: Array<Pick<UpdateRequestItem, 'fromVersion' | 'packageName' | 'toVersion'>>;
  },
): { title: string; url: string } {
  const [first, ...others] = request.items;
  const title =
    first && others.length === 0
      ? `${first.packageName} ${first.fromVersion} → ${first.toVersion}`
      : `${request.items.length} package updates`;
  return { title, url: new URL(`/updates/${request.id}`, ENV.PUBLIC_URL).toString() };
}

/**
 * Link to an issue or pull request in the inbox.
 *
 * @param item - Item with its identifier.
 * @returns The absolute address of its details.
 */
export function workItemUrl(item: Pick<WorkItem, 'id'>): string {
  return new URL(`/inbox/${item.id}`, ENV.PUBLIC_URL).toString();
}
