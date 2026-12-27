import { ENV } from '../../config/env.js';
import type { PackageUpdate } from '../../generated/prisma/client.js';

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
