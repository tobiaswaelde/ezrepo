import type { BadgeProps } from '#ui/types';

import type { UpdateRequestState } from '~/types/api/resources';

/** Present the state of an approved package update consistently in lists and details. */
export function useUpdateRequestState(): {
  getColor: (state: UpdateRequestState) => NonNullable<BadgeProps['color']>;
  isActive: (state: UpdateRequestState) => boolean;
} {
  const getColor = (state: UpdateRequestState): NonNullable<BadgeProps['color']> => {
    if (state === 'COMPLETED') return 'success';
    if (state === 'NEEDS_HELP') return 'error';
    if (state === 'AWAITING_MERGE') return 'warning';
    return state === 'CANCELLED' ? 'neutral' : 'info';
  };
  const isActive = (state: UpdateRequestState): boolean => state !== 'COMPLETED' && state !== 'CANCELLED';

  return { getColor, isActive };
}
