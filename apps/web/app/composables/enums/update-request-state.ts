import type { BadgeProps } from '#ui/types';

import type { UpdateRequestState } from '~/types/api/resources';

/** Present the state of an approved package update consistently in lists and details. */
export function useUpdateRequestState(): {
  getColor: (state: UpdateRequestState) => NonNullable<BadgeProps['color']>;
  getIcon: (state: UpdateRequestState) => string;
  isActive: (state: UpdateRequestState) => boolean;
  isWorking: (state: UpdateRequestState) => boolean;
} {
  const getColor = (state: UpdateRequestState): NonNullable<BadgeProps['color']> => {
    if (state === 'COMPLETED') return 'success';
    if (state === 'NEEDS_HELP') return 'error';
    if (state === 'AWAITING_MERGE') return 'warning';
    return state === 'CANCELLED' ? 'neutral' : 'info';
  };
  const isActive = (state: UpdateRequestState): boolean => state !== 'COMPLETED' && state !== 'CANCELLED';
  /** Whether the checks or the runner work on the update, without waiting for a person or for the runner. */
  const isWorking = (state: UpdateRequestState): boolean =>
    ['AI_REPAIRING', 'CHECKING', 'MERGING', 'REPAIRING'].includes(state);
  const getIcon = (state: UpdateRequestState): string => {
    if (isWorking(state)) return 'i-lucide-loader-circle';
    if (state === 'COMPLETED') return 'i-lucide-circle-check';
    if (state === 'NEEDS_HELP') return 'i-lucide-circle-alert';
    if (state === 'AWAITING_MERGE') return 'i-lucide-hand';
    return state === 'CANCELLED' ? 'i-lucide-ban' : 'i-lucide-clock';
  };

  return { getColor, getIcon, isActive, isWorking };
}
