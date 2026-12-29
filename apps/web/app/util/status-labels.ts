import type { StatusLabels, WorkItemState } from '~/types/api/resources';

/**
 * Find the problem of one label name before it is sent to the API.
 *
 * @param labels - Names of all statuses.
 * @param state - Status whose name is checked.
 * @returns The locale key of the problem, or undefined for a valid or empty name.
 */
export function findStatusLabelProblem(
  labels: StatusLabels,
  state: WorkItemState,
): 'comma' | 'duplicate' | 'length' | undefined {
  const name = labels[state].trim();
  if (name.length > 50) return 'length';
  if (name.includes(',')) return 'comma';
  const duplicate = Object.entries(labels).some(
    ([other, value]) => other !== state && value.trim().toLowerCase() === name.toLowerCase(),
  );
  return name && duplicate ? 'duplicate' : undefined;
}
