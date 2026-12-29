import type { Prisma, WorkItemState } from '../../generated/prisma/client.js';

/** Label names for installations without own settings. New items keep their labels unchanged. */
const defaultStatusLabels: Record<WorkItemState, string> = {
  APPROVED: 'ezrepo-approved',
  DONE: 'ezrepo-done',
  FAILED: 'ezrepo-failed',
  IN_PROGRESS: 'ezrepo-in-progress',
  IN_REVIEW: 'ezrepo-in-review',
  NEW: '',
  PLANNED: 'ezrepo-planned',
  REJECTED: 'ezrepo-rejected',
};

/**
 * Complete the stored label names with their defaults.
 *
 * @param stored - Validated names from the application settings, if there are any.
 * @returns One name for each status. An empty name disables the label.
 */
export function resolveStatusLabels(stored: Prisma.JsonValue | undefined): Record<WorkItemState, string> {
  return { ...defaultStatusLabels, ...(stored as Partial<Record<WorkItemState, string>> | undefined) };
}
