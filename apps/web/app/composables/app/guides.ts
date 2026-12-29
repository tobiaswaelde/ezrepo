import { computed, watch } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { hasUnsavedChanges } from '~/composables/use-unsaved-changes-guard';
import { pageGuides } from '~/guides';
import type { GuideDefinition } from '~/guides/types';
import { useAuthStore } from '~/store/auth';
import type { GuideResult, Guides } from '~/types/api/guides';
import { isDialogOpen, waitForPage } from '~/util/guide-targets';
import { getAccessibleGuides, getGuideStatus, matchesGuide } from '~/util/guides';

/** Guide that is playing at the moment. */
export interface ActiveGuide {
  definition: GuideDefinition;
  /** Steps that were left out because their target is missing. */
  missing: number[];
  /** Whether the bubble offers to turn off the automatic start. */
  offersToTurnOff?: boolean;
  step: number;
}

/** Results of the signed-in user. They are missing while they load and after a failed request. */
interface OwnGuides extends Guides {
  userId: string;
}

/** Share the guides of the current user, their results, and the guide that is playing. */
export function useGuides() {
  const api = useEzRepoApi();
  const auth = useAuthStore();
  const active = useState<ActiveGuide | null>('ezrepo.guides.active', () => null);
  const own = useState<OwnGuides | null>('ezrepo.guides.own', () => null);

  const accessibleGuides = computed(() => getAccessibleGuides(pageGuides, auth.user?.role));

  /** Load the results of the current user. Without them, no guide starts by itself. */
  async function load(): Promise<void> {
    const userId = auth.user?.id;
    if (!userId || own.value?.userId === userId) return;
    own.value = null;
    try {
      const { data } = await api.guides.get();
      if (auth.user?.id === userId) own.value = { autoStart: data.autoStart, states: [...data.states], userId };
    } catch {
      // The help window still works without the results.
    }
  }

  /** Describe the last result of a guide. */
  function getStatus(guide: GuideDefinition) {
    return getGuideStatus(
      guide,
      own.value?.states.find(({ key }) => key === guide.key),
    );
  }

  /** Play a guide on the current page. Only one guide can play at a time. */
  function start(definition: GuideDefinition, options: { offersToTurnOff?: boolean } = {}): void {
    if (active.value || definition.steps.length === 0) return;
    active.value = { definition, missing: [], step: 0, ...options };
  }

  /** End the playing guide and remember its result. */
  function end(status: GuideResult): void {
    if (!active.value) return;
    const { key, version } = active.value.definition;
    active.value = null;
    if (own.value) {
      const previous = own.value.states.find((state) => state.key === key);
      const result = previous?.status === 'COMPLETED' ? 'COMPLETED' : status;
      own.value = {
        ...own.value,
        states: [...own.value.states.filter((state) => state !== previous), { key, status: result, version }],
      };
    }
    // After a failed request, the guide starts again on the next visit with a new page.
    void api.guides.save(key, { status, version }).catch(() => undefined);
  }

  /** Turn the automatic start on or off. */
  async function setAutoStart(autoStart: boolean): Promise<void> {
    const { data } = await api.guides.update(autoStart);
    if (own.value) own.value = { ...own.value, autoStart: data.autoStart };
    else if (auth.user) own.value = { autoStart: data.autoStart, states: [...data.states], userId: auth.user.id };
  }

  /** Forget all results, so that every guide is new again. */
  async function reset(): Promise<void> {
    await api.guides.reset();
    if (own.value) own.value = { ...own.value, states: [] };
  }

  return { accessibleGuides, active, end, getStatus, load, own, reset, setAutoStart, start };
}

/** Control the steps of the playing guide. */
export function useGuidePlayer() {
  const { active, end } = useGuides();
  const step = computed(() => active.value?.definition.steps[active.value.step]);

  /** Go to the nearest step in a direction that was not left out. Going beyond the last step finishes the guide. */
  function move(direction: -1 | 1): void {
    if (!active.value) return;
    const { definition, missing } = active.value;
    let next = active.value.step + direction;
    while (missing.includes(next)) next += direction;
    if (next < 0) return;
    if (next >= definition.steps.length) end('COMPLETED');
    else active.value = { ...active.value, step: next };
  }

  /** Leave out the current step because its target is missing. */
  function leaveOut(): void {
    if (!active.value) return;
    active.value = { ...active.value, missing: [...active.value.missing, active.value.step] };
    move(1);
  }

  return { active, back: () => move(-1), leaveOut, next: () => move(1), skip: () => end('SKIPPED'), step };
}

/** Start the guide of a page on the first visit, and end it when the user leaves the page. */
export function useAutomaticGuides(): void {
  const route = useRoute();
  const { accessibleGuides, active, end, getStatus, load, own, start } = useGuides();

  /** Start the guide of the current page, unless it would interrupt the user. */
  async function startAutomatically(isCurrent: () => boolean): Promise<void> {
    const guide = accessibleGuides.value.find((candidate) => matchesGuide(candidate, route.path));
    if (!guide || !own.value?.autoStart || getStatus(guide) !== 'new') return;
    await waitForPage(isCurrent);
    if (!isCurrent() || active.value || !own.value?.autoStart || isDialogOpen() || hasUnsavedChanges()) return;
    start(guide, { offersToTurnOff: own.value.states.length === 0 });
  }

  watch(
    [() => route.path, () => own.value?.userId],
    ([path], _, onCleanup) => {
      let current = true;
      onCleanup(() => {
        current = false;
      });
      if (active.value && !matchesGuide(active.value.definition, path)) end('SKIPPED');
      void startAutomatically(() => current);
    },
    { immediate: true },
  );
  void load();
}
