import type { BadgeProps } from '#ui/types';

import type { WorkItemState } from '~/types/api/resources';

/** Present the approval status of issues and pull requests consistently. */
export function useWorkItemState(): { getColor: (state: WorkItemState) => NonNullable<BadgeProps['color']> } {
  const colors: Record<WorkItemState, NonNullable<BadgeProps['color']>> = {
    APPROVED: 'info',
    DONE: 'success',
    FAILED: 'error',
    IN_PROGRESS: 'info',
    IN_REVIEW: 'info',
    NEW: 'primary',
    PLANNED: 'warning',
    REJECTED: 'neutral',
  };

  return { getColor: (state) => colors[state] };
}
