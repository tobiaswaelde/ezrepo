import type { UpdateRequest } from '~/types/api/resources';

/**
 * Name an approved update by its package, or a bundle by its size.
 *
 * @param request - Approved update with its version changes.
 * @param bundleName - Localized name of a bundle with the supplied size.
 * @returns The display name.
 */
export function updateRequestTitle(
  request: Pick<UpdateRequest, 'items'>,
  bundleName: (count: number) => string,
): string {
  const [first] = request.items;
  return first && request.items.length === 1
    ? `${first.packageName} ${first.fromVersion} → ${first.toVersion}`
    : bundleName(request.items.length);
}
