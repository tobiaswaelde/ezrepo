import { computed } from 'vue';

import type { GuideDefinition } from '~/guides/types';

/** Guide that is playing at the moment. */
export interface ActiveGuide {
  definition: GuideDefinition;
  /** Steps that were left out because their target is missing. */
  missing: number[];
  step: number;
}

/** Share the playing guide between the page and the player. Only one guide can play at a time. */
export function useGuidePlayer() {
  const active = useState<ActiveGuide | null>('ezrepo.guides.active', () => null);
  const step = computed(() => active.value?.definition.steps[active.value.step]);

  /** Go to the nearest step in a direction that was not left out. Going beyond the last step ends the guide. */
  function move(direction: -1 | 1): void {
    if (!active.value) return;
    const { definition, missing } = active.value;
    let next = active.value.step + direction;
    while (missing.includes(next)) next += direction;
    if (next < 0) return;
    if (next >= definition.steps.length) stop();
    else active.value = { ...active.value, step: next };
  }

  /** Leave out the current step because its target is missing. */
  function leaveOut(): void {
    if (!active.value) return;
    active.value = { ...active.value, missing: [...active.value.missing, active.value.step] };
    move(1);
  }

  /** End the guide. */
  function stop(): void {
    active.value = null;
  }

  return { active, back: () => move(-1), leaveOut, next: () => move(1), step, stop };
}
