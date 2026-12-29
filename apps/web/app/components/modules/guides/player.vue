<template>
  <template v-if="active">
    <Teleport v-if="layer" :key="`spotlight-${layer}`" to="body">
      <ModulesGuidesSpotlight :rect="highlight" :viewport="viewport" />
    </Teleport>
    <ModulesGuidesStepPopover
      v-if="shownStep"
      :key="`bubble-${layer}`"
      :can-go-back="canGoBack"
      :current="current"
      :description="t(`guides.steps.${shownStep.text}.description`)"
      :docs="shownStep.docs"
      :offers-to-turn-off="active.offersToTurnOff && !canGoBack"
      :hides-next="shownStep.advance === 'condition'"
      :last-step-label="shownStep.lastStepLabel && t(shownStep.lastStepLabel)"
      :links="shownStep.links"
      :next-label="shownStep.nextLabel && t(shownStep.nextLabel)"
      :problems="showsProblems && shownStep.problems ? t(shownStep.problems) : undefined"
      :sheet="sheet"
      :title="t(`guides.steps.${shownStep.text}.title`)"
      :total="total"
      :waits-for-progress="Boolean(shownStep.problems)"
      :waits-for-target="waitsForClick"
      @back="back"
      @follow="follow"
      @last-step="goToLastStep"
      @next="next"
      @skip="skip"
      @turn-off="turnOff"
    />
  </template>
</template>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';

import { useAutomaticGuides, useGuidePlayer, useGuides } from '~/composables/app/guides';
import type { GuideStep } from '~/guides/types';
import {
  getHighlight,
  type GuideRect,
  guideSheetBreakpoint,
  type GuideSize,
  interpolateRect,
  overlaps,
  placeBubble,
} from '~/util/guide-geometry';
import {
  findGuideBubble,
  findGuideTarget,
  getTabbableElements,
  isPageLoading,
  isVisibleElement,
  scrollToElement,
} from '~/util/guide-targets';

/** Time in milliseconds until a missing target uses the fallback of its step. */
const targetTimeout = 3_000;
/** Longest time in milliseconds to wait for a page that still loads its data. */
const loadingTimeout = 15_000;
const movementDuration = 250;
/** Height of the bars above a page, which a tall target cannot use. */
const tallTargetSpace = 120;
/** Time in milliseconds between two checks of the setup progress. */
const progressInterval = 5_000;
/** Time in milliseconds until a step without a result explains typical problems. */
const problemsDelay = 60_000;

const { t } = useI18n();
const toast = useToast();
const { active, back, canGoBack, checkProgress, goToLastStep, leaveDialog, leaveOut, next, path, pause, skip, step } =
  useGuidePlayer();
// The route of the router changes at once, while the route of a component waits for the next page.
const { currentRoute } = useRouter();
const { setAutoStart } = useGuides();
const target = shallowRef<HTMLElement>();
/** Step in the bubble. It is empty while the guide looks for the next target. */
const shownStep = shallowRef<GuideStep>();
/** Changes with each shown step, so that the bubble is always above a dialog that opened in between. */
const layer = ref(0);
const highlight = shallowRef<GuideRect>();
const viewport = shallowRef<GuideSize>({ height: 0, width: 0 });
const sheet = ref<'bottom' | 'top'>();
/** Whether the target needs the whole height, so that the bubble has no free side. */
const needsSheet = ref(false);
const showsProblems = ref(false);
const waitsForClick = computed(() => shownStep.value?.advance === 'click' && target.value !== undefined);
const total = computed(() => (active.value ? active.value.definition.steps.length - active.value.missing.length : 0));
const current = computed(() => {
  if (!active.value) return 0;
  const { missing, step: index } = active.value;
  return index + 1 - missing.filter((leftOut) => leftOut < index).length;
});

let frame = 0;
let isChecking = false;
let searchStart = 0;
let movementStart = 0;
let movementFrom: GuideRect | undefined;
let bubbleFrom: GuideRect | undefined;
let bubble: GuideRect | undefined;
let previousTop: number | undefined;
let previousFocus: HTMLElement | null = null;

/** Tell whether the user prefers no movement. */
function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Leave out all steps of a page guide that the page does not offer now, so that the progress is right from the start.
 *
 * @returns Whether the guide continues with another step than the first one.
 */
function leaveOutMissing(): boolean {
  if (!active.value || active.value.definition.isWorkflow || isPageLoading()) return false;
  const missing = active.value.definition.steps.flatMap(({ fallback, part, target: name }, index) =>
    fallback === 'skip' && name && !findGuideTarget(name, part) ? [index] : [],
  );
  active.value = { ...active.value, missing };
  if (!missing.includes(active.value.step)) return false;
  frame = requestAnimationFrame(update);
  next();
  return true;
}

/** Look for the target of the current step. */
function startSearch(): void {
  shownStep.value = undefined;
  target.value = undefined;
  searchStart = performance.now();
  search(searchStart);
}

/** Show the current step as soon as its target exists, or use its fallback. */
function search(now: number): void {
  if (!step.value) return;
  if (path.value && path.value !== currentRoute.value.path) {
    // The page of the step is still opening.
    searchStart = now;
    return;
  }
  const { fallback, inDialog, part, target: name } = step.value;
  const element = name ? findGuideTarget(name, part) : undefined;
  if (name && !element) {
    const elapsed = now - searchStart;
    if (elapsed < targetTimeout || (isPageLoading() && elapsed < loadingTimeout)) return;
    if (inDialog) return void closeStep();
    if (fallback === 'skip') return leaveOut();
  }
  show(element);
}

/** Show the current step at its target, or in the center without one. */
function show(element: HTMLElement | undefined): void {
  updateViewport();
  needsSheet.value = false;
  sheet.value = usesSheet() ? 'bottom' : undefined;
  previousTop = undefined;
  movementFrom = highlight.value;
  bubbleFrom = bubble;
  movementStart = performance.now();
  target.value = element;
  shownStep.value = step.value;
  layer.value += 1;
  void nextTick(() => {
    scrollToTarget();
    moveAlong(performance.now());
  });
}

/** Move the target into the view. */
function scrollToTarget(): void {
  updateSheetHeight();
  const element = target.value;
  if (!element) return;
  // The sheet covers a part of the screen, so the target moves above it at once.
  const behavior = usesSheet() || prefersReducedMotion() ? 'instant' : 'smooth';
  const coveredHeight = getSheetHeight();
  const isTall = element.offsetHeight > viewport.value.height - coveredHeight - tallTargetSpace;
  scrollToElement(element, { behavior, block: isTall ? 'start' : 'center', coveredHeight });
}

/** Read the size of the browser area. */
function updateViewport(): void {
  const { height, width } = viewport.value;
  if (height === window.innerHeight && width === window.innerWidth) return;
  viewport.value = { height: window.innerHeight, width: window.innerWidth };
}

/** Tell whether the bubble is a sheet. */
function usesSheet(): boolean {
  return needsSheet.value || viewport.value.width < guideSheetBreakpoint;
}

/** Return the height that the sheet covers at the lower edge. */
function getSheetHeight(): number {
  return sheet.value === 'bottom' ? (findGuideBubble()?.offsetHeight ?? 0) : 0;
}

/** Reserve the space of the sheet, so that every target can be scrolled above it. */
function updateSheetHeight(): void {
  const root = document.documentElement;
  const height = active.value && sheet.value === 'bottom' ? findGuideBubble()?.offsetHeight : undefined;
  if (height === undefined) root.style.removeProperty('--guide-sheet-height');
  else root.style.setProperty('--guide-sheet-height', `${height}px`);
  root.toggleAttribute('data-guide-sheet', height !== undefined);
}

/** Tell whether the dialog of the next step is already open, for example after a shortcut. */
function isNextDialogOpen(): boolean {
  const following = active.value?.definition.steps[active.value.step + 1];
  return Boolean(following?.inDialog && following.target && findGuideTarget(following.target));
}

/** Follow the target, for example while the page scrolls or a dialog opens. */
function moveAlong(now: number): void {
  // A page can replace its elements while it loads, and a dialog can close.
  if (target.value && !isVisibleElement(target.value)) {
    if (step.value?.inDialog) void closeStep();
    else startSearch();
    return;
  }
  if (waitsForClick.value && isNextDialogOpen()) return next();
  updateViewport();
  if (usesSheet() !== Boolean(sheet.value)) sheet.value = usesSheet() ? 'bottom' : undefined;

  const progress = prefersReducedMotion() ? 1 : (now - movementStart) / movementDuration;
  const goal = target.value && getHighlight(target.value.getBoundingClientRect(), viewport.value);
  // A target that is taller than the free space continues below the sheet.
  if (goal && goal.top < viewport.value.height - getSheetHeight())
    goal.height = Math.min(goal.height, viewport.value.height - getSheetHeight() - goal.top);
  const moved = goal && movementFrom ? interpolateRect(movementFrom, goal, progress) : goal;
  if (JSON.stringify(moved) !== JSON.stringify(highlight.value)) highlight.value = moved;

  const element = findGuideBubble();
  if (!element) return;
  if (sheet.value) followSheet(element, goal);
  else moveBubble(element, goal, progress);
}

/** Move the sheet to the upper edge if its target cannot be scrolled above it. */
function followSheet(element: HTMLElement, goal: GuideRect | undefined): void {
  updateSheetHeight();
  const isSettled = goal !== undefined && goal.top === previousTop;
  previousTop = goal?.top;
  if (!isSettled || sheet.value === 'top' || goal.top < element.offsetHeight) return;
  if (overlaps(goal, element.getBoundingClientRect())) sheet.value = 'top';
}

/** Place the bubble beside its target. */
function moveBubble(element: HTMLElement, goal: GuideRect | undefined, progress: number): void {
  const size = { height: element.offsetHeight, width: element.offsetWidth };
  const position = { ...placeBubble(goal, size, viewport.value), ...size };
  bubble = bubbleFrom ? interpolateRect({ ...bubbleFrom, ...size }, position, progress) : position;
  if (goal && progress >= 1 && overlaps(goal, bubble) && goal.top === previousTop) {
    needsSheet.value = true;
    sheet.value = 'bottom';
    previousTop = undefined;
    void nextTick(scrollToTarget);
    return;
  }
  previousTop = goal?.top;
  document.documentElement.style.setProperty('--guide-bubble-left', `${bubble.left}px`);
  document.documentElement.style.setProperty('--guide-bubble-top', `${bubble.top}px`);
}

/** Read the progress after the dialog of a step was closed. */
async function closeStep(): Promise<void> {
  shownStep.value = undefined;
  target.value = undefined;
  isChecking = true;
  await leaveDialog();
  isChecking = false;
}

/** Open the page of the current step. The user can stay on a page with unsaved changes. */
async function openPage(): Promise<void> {
  const goal = path.value;
  if (!goal || goal === currentRoute.value.path) return;
  if (step.value?.route?.includes(':id') && !active.value?.entryId) return leaveOut();
  await navigateTo(goal);
  if (path.value === goal && currentRoute.value.path !== goal) pause();
}

/** Finish the guide and open a page that it suggests. */
async function follow(to: string): Promise<void> {
  next();
  await navigateTo(to);
}

/** Search or follow once per frame, because pages scroll, load, and resize without a common event. */
function update(now: number): void {
  if (shownStep.value) moveAlong(now);
  else if (!isChecking) search(now);
  frame = requestAnimationFrame(update);
}

/** Return the focus to the element that had it, or to the dialog that is open now. */
function returnFocus(): void {
  const dialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].at(-1);
  if (dialog && !dialog.contains(previousFocus)) dialog.focus();
  else if (previousFocus && isVisibleElement(previousFocus)) previousFocus.focus();
  else document.querySelector<HTMLElement>('#main-content')?.focus({ preventScroll: true });
  previousFocus = null;
}

/** Remember the focused element, unless it belongs to the guide. */
function rememberFocus(): void {
  const element = document.activeElement;
  if (element instanceof HTMLElement && element !== document.body && !findGuideBubble()?.contains(element))
    previousFocus = element;
}

/** Forget everything about the finished guide. */
function reset(): void {
  cancelAnimationFrame(frame);
  shownStep.value = undefined;
  target.value = undefined;
  highlight.value = undefined;
  movementFrom = undefined;
  bubbleFrom = undefined;
  bubble = undefined;
  layer.value = 0;
  updateSheetHeight();
}

/** Keep the Tab key in the bubble and its target. Menus that open from the target keep their own order. */
function moveFocus(event: KeyboardEvent): void {
  const element = findGuideBubble();
  if (!element) return;
  const focused = document.activeElement;
  const isInside = [document.body, element, target.value].some((area) => area === focused);
  const elements = [element, target.value].flatMap((area) => (area ? getTabbableElements(area) : []));
  const index = elements.indexOf(focused as HTMLElement);
  if (index < 0 && !isInside && !element.contains(focused) && !target.value?.contains(focused)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const nextIndex = index < 0 ? (event.shiftKey ? -1 : 0) : index + (event.shiftKey ? -1 : 1);
  elements.at(nextIndex % elements.length)?.focus();
}

useEventListener(
  'keydown',
  (event) => {
    if (!active.value) return;
    if (event.key === 'Tab') moveFocus(event);
    // The bubble handles Escape itself. Without it, the guide still looks for a target.
    else if (event.key === 'Escape' && !shownStep.value) skip();
  },
  { capture: true },
);
useEventListener(
  document,
  'click',
  (event) => {
    if (!waitsForClick.value || !target.value?.contains(event.target as Node)) return;
    void nextTick(next);
  },
  { capture: true },
);

watch(
  [() => active.value?.definition.key, () => active.value?.step],
  ([key], [previousKey]) => {
    if (key === undefined) {
      reset();
      setTimeout(returnFocus);
      return;
    }
    if (key !== previousKey) {
      reset();
      rememberFocus();
      if (leaveOutMissing()) return;
      frame = requestAnimationFrame(update);
    }
    startSearch();
    void openPage();
  },
  { flush: 'post' },
);
watch(step, (_step, _previous, onCleanup) => {
  showsProblems.value = false;
  if (!step.value?.completedBy || step.value.inDialog) return;
  const check = setInterval(() => {
    if (document.visibilityState === 'visible') void checkProgress();
  }, progressInterval);
  const explain = setTimeout(() => {
    showsProblems.value = true;
  }, problemsDelay);
  onCleanup(() => {
    clearInterval(check);
    clearTimeout(explain);
  });
});

/** End the guide and stop starting others by themselves. */
function turnOff(): void {
  skip();
  void setAutoStart(false).catch(() => toast.add({ color: 'error', title: t('guides.saveError') }));
}

onBeforeUnmount(() => {
  active.value = null;
  reset();
});
useAutomaticGuides();
</script>
