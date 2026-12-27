import semver from 'semver';

import type { PackageUpdate, SecurityAlert } from '../../generated/prisma/client.js';

/** Package ecosystem used by GitHub advisories for each Renovate manager with known alerts. */
const ecosystemByManager: Record<string, string> = {
  bundler: 'rubygems',
  cargo: 'rust',
  composer: 'composer',
  'github-actions': 'actions',
  gomod: 'go',
  gradle: 'maven',
  maven: 'maven',
  npm: 'npm',
  nuget: 'nuget',
  pep621: 'pip',
  pip_requirements: 'pip',
  pipenv: 'pip',
  poetry: 'pip',
  pub: 'pub',
};

/**
 * Decide whether an available update replaces a vulnerable version with a fixed one.
 *
 * The manifest is not compared, because providers often report the lockfile instead of the file that declares the
 * package.
 *
 * @param update - Available package update.
 * @param alert - Open dependency alert of the same repository.
 * @returns Whether the update reaches the fixed version while the current version does not.
 */
export function fixesAlert(
  update: Pick<PackageUpdate, 'currentVersion' | 'manager' | 'newVersion' | 'packageName'>,
  alert: Pick<SecurityAlert, 'ecosystem' | 'fixedVersion' | 'packageName'>,
): boolean {
  if (alert.packageName?.toLowerCase() !== update.packageName.toLowerCase()) return false;
  const ecosystem = ecosystemByManager[update.manager];
  if (alert.ecosystem && ecosystem && alert.ecosystem.toLowerCase() !== ecosystem) return false;
  const [current, next, fixed] = [update.currentVersion, update.newVersion, alert.fixedVersion].map((version) =>
    semver.coerce(version, { includePrerelease: true }),
  );
  return Boolean(current && next && fixed && semver.lt(current, fixed) && semver.gte(next, fixed));
}
