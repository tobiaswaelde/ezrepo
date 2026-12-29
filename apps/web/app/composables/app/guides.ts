import { computed, watch } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useSetupProgress } from '~/composables/app/setup-progress';
import { hasUnsavedChanges } from '~/composables/use-unsaved-changes-guard';
import { guides } from '~/guides';
import { setupGuide } from '~/guides/setup';
import type { GuideDefinition } from '~/guides/types';
import { useAuthStore } from '~/store/auth';
import type { GuideResult, Guides } from '~/types/api/guides';
import { isDialogOpen, waitForPage } from '~/util/guide-targets';
import { getAccessibleGuides, getGuidePath, getGuideStatus, matchesGuide } from '~/util/guides';

/** Guide that is playing at the moment. */
export interface ActiveGuide {
  definition: GuideDefinition;
  /** Entry that the steps of a workflow explain. It stays the same until the guide ends. */
  entryId?: string;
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

  const accessibleGuides = computed(() => getAccessibleGuides(guides, auth.user?.role));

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
  function start(
    definition: GuideDefinition,
    options: Partial<Omit<ActiveGuide, 'definition' | 'missing'>> = {},
  ): void {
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

  /** Stop the playing guide without a result, so that the user can continue it later. */
  function pause(): void {
    active.value = null;
  }

  return { accessibleGuides, active, end, getStatus, load, own, pause, reset, setAutoStart, start };
}

/** Provide the current step of the playing guide and the ways to other steps. */
export function useGuidePlayer() {
  const { active, end, pause } = useGuides();
  const { progress, refresh } = useSetupProgress();
  const step = computed(() => active.value?.definition.steps[active.value.step]);

  /** Tell whether a step is finished, so that the guide leaves it out. */
  function isDone(index: number): boolean {
    const condition = active.value?.definition.steps[index]?.completedBy;
    return condition !== undefined && progress.value?.[condition] === true;
  }

  /** Find the nearest step in a direction that was not left out and is not finished. */
  function findStep(direction: -1 | 1): number {
    if (!active.value) return -1;
    let index = active.value.step + direction;
    while (active.value.missing.includes(index) || isDone(index)) index += direction;
    return index;
  }

  /** Go to a step. Going beyond the last step finishes the guide. */
  function goTo(index: number): void {
    if (!active.value || index < 0) return;
    if (index >= active.value.definition.steps.length) end('COMPLETED');
    else {
      const entryId = active.value.entryId ?? progress.value?.targetRepositoryId ?? undefined;
      active.value = { ...active.value, entryId, step: index };
    }
  }

  /** Leave out the current step because its target is missing. */
  function leaveOut(): void {
    if (!active.value) return;
    active.value = { ...active.value, missing: [...active.value.missing, active.value.step] };
    goTo(findStep(1));
  }

  /** Continue when the condition of the current step is met. */
  async function checkProgress(): Promise<void> {
    const checked = step.value;
    if (!checked?.completedBy) return;
    await refresh();
    if (active.value && step.value === checked && isDone(active.value.step)) goTo(findStep(1));
  }

  /** Continue after the dialog of a step was closed, or go back to the step that opens it. */
  async function leaveDialog(): Promise<void> {
    const left = step.value;
    await checkProgress();
    if (active.value && step.value === left) goTo(active.value.step - 1);
  }

  /** Address of the current step, or nothing when it belongs to the page that is open. */
  const path = computed(() => {
    const route = step.value?.route;
    return route && getGuidePath({ route }, active.value?.entryId);
  });

  return {
    active,
    back: () => goTo(findStep(-1)),
    canGoBack: computed(() => !step.value?.inDialog && findStep(-1) >= 0),
    checkProgress,
    goToLastStep: () => goTo((active.value?.definition.steps.length ?? 0) - 1),
    leaveDialog,
    leaveOut,
    next: () => goTo(findStep(1)),
    path,
    pause,
    skip: () => end('SKIPPED'),
    step,
  };
}

/** Start the setup guide at its first open step. */
export function useSetupGuide() {
  const { accessibleGuides, start } = useGuides();
  const { progress, refresh } = useSetupProgress();

  /** Read the progress and play the guide, unless another one plays. */
  async function startSetup(options: { offersToTurnOff?: boolean } = {}): Promise<void> {
    const guide = accessibleGuides.value.find(({ key }) => key === setupGuide.key);
    if (!guide) return;
    await refresh();
    // The first steps can already be finished, for example after the sign-in at a provider.
    const step = guide.steps.findIndex(({ completedBy }) => !completedBy || progress.value?.[completedBy] !== true);
    start(guide, { ...options, entryId: progress.value?.targetRepositoryId ?? undefined, step });
  }

  return { startSetup };
}

/** Start guides on the first visit of a page, and end them when the user leaves the page. */
export function useAutomaticGuides(): void {
  const route = useRoute();
  const { accessibleGuides, active, end, getStatus, load, own, pause, start } = useGuides();
  const { progress, refresh } = useSetupProgress();
  const { path: stepPath } = useGuidePlayer();
  const { startSetup } = useSetupGuide();
  const router = useRouter();
  let hasOfferedSetup = false;

  /** Choose the setup guide for an empty installation, or else the guide of the current page. */
  async function findGuide(): Promise<GuideDefinition | undefined> {
    const setup = accessibleGuides.value.find(({ key }) => key === setupGuide.key);
    if (setup && !hasOfferedSetup && getStatus(setup) === 'new') {
      hasOfferedSetup = true;
      await refresh();
      if (progress.value?.repository === false) return setup;
    }
    return accessibleGuides.value.find((guide) => !guide.isWorkflow && matchesGuide(guide, route.path));
  }

  /** Start a guide, unless it would interrupt the user. */
  async function startAutomatically(isCurrent: () => boolean): Promise<void> {
    if (!own.value?.autoStart) return;
    const guide = await findGuide();
    if (!guide || getStatus(guide) !== 'new') return;
    await waitForPage(isCurrent);
    if (!isCurrent() || active.value || !own.value?.autoStart || isDialogOpen() || hasUnsavedChanges()) return;
    const options = { offersToTurnOff: own.value.states.length === 0 };
    if (guide.isWorkflow) await startSetup(options);
    else start(guide, options);
  }

  /** End a page guide on another page. The setup guide only pauses, because its steps lead to several pages. */
  function leavePage(path: string): void {
    if (!active.value) return;
    const { definition } = active.value;
    if (!definition.isWorkflow) {
      if (!matchesGuide(definition, path)) end('SKIPPED');
    } else if (stepPath.value && stepPath.value !== path) pause();
  }

  watch(
    [() => route.path, () => own.value?.userId],
    (_value, _previous, onCleanup) => {
      let current = true;
      onCleanup(() => {
        current = false;
      });
      void startAutomatically(() => current);
    },
    { immediate: true },
  );
  // The route of the router changes at once, while the route of a component waits for the next page.
  watch(() => router.currentRoute.value.path, leavePage);
  void load();
}
