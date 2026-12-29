<template>
  <template v-if="active">
    <Teleport v-if="layer" :key="`spotlight-${layer}`" to="body">
      <ModulesGuidesSpotlight :rect="highlight" :viewport="viewport" />
    </Teleport>
    <ModulesGuidesStepPopover
      v-if="shownStep"
      :key="`bubble-${layer}`"
      :current="current"
      :description="t(`guides.steps.${shownStep.text}.description`)"
      :docs="shownStep.docs"
      :offers-to-turn-off="active.offersToTurnOff"
      :sheet="sheet"
      :title="t(`guides.steps.${shownStep.text}.title`)"
      :total="total"
      :waits-for-target="waitsForClick"
      @back="back"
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
} from '~/util/guide-targets';

/** Time in milliseconds until a missing target uses the fallback of its step. */
const targetTimeout = 3_000;
/** Longest time in milliseconds to wait for a page that still loads its data. */
const loadingTimeout = 15_000;
const movementDuration = 250;

const { t } = useI18n();
const toast = useToast();
const { active, back, leaveOut, next, skip, step } = useGuidePlayer();
const { setAutoStart } = useGuides();
const target = shallowRef<HTMLElement>();
/** Step in the bubble. It is empty while the guide looks for the next target. */
const shownStep = shallowRef<GuideStep>();
/** Changes with each shown step, so that the bubble is always above a dialog that opened in between. */
const layer = ref(0);
const highlight = shallowRef<GuideRect>();
const viewport = shallowRef<GuideSize>({ height: 0, width: 0 });
const sheet = ref<'bottom' | 'top'>();
const waitsForClick = computed(() => shownStep.value?.advance === 'click' && target.value !== undefined);
const total = computed(() => (active.value ? active.value.definition.steps.length - active.value.missing.length : 0));
const current = computed(() => {
  if (!active.value) return 0;
  const { missing, step: index } = active.value;
  return index + 1 - missing.filter((leftOut) => leftOut < index).length;
});

let frame = 0;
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
  const { fallback, part, target: name } = step.value;
  const element = name ? findGuideTarget(name, part) : undefined;
  if (name && !element) {
    const elapsed = now - searchStart;
    if (elapsed < targetTimeout || (isPageLoading() && elapsed < loadingTimeout)) return;
    if (fallback === 'skip') return leaveOut();
  }
  show(element);
}

/** Show the current step at its target, or in the center without one. */
function show(element: HTMLElement | undefined): void {
  updateViewport();
  sheet.value = isNarrow() ? 'bottom' : undefined;
  previousTop = undefined;
  movementFrom = highlight.value;
  bubbleFrom = bubble;
  movementStart = performance.now();
  target.value = element;
  shownStep.value = step.value;
  layer.value += 1;
  void nextTick(() => {
    updateSheetHeight();
    // The sheet covers a part of narrow screens, so the target moves above it at once.
    const behavior = isNarrow() || prefersReducedMotion() ? 'instant' : 'smooth';
    const isTall = element !== undefined && element.offsetHeight > viewport.value.height - getSheetHeight();
    element?.scrollIntoView({ behavior, block: isTall ? 'start' : 'center', inline: 'nearest' });
    follow(performance.now());
  });
}

/** Read the size of the browser area. */
function updateViewport(): void {
  const { height, width } = viewport.value;
  if (height === window.innerHeight && width === window.innerWidth) return;
  viewport.value = { height: window.innerHeight, width: window.innerWidth };
}

/** Tell whether the bubble is a sheet. */
function isNarrow(): boolean {
  return viewport.value.width < guideSheetBreakpoint;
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

/** Follow the target, for example while the page scrolls or a dialog opens. */
function follow(now: number): void {
  // A page can replace its elements while it loads, and a dialog can close.
  if (target.value && !isVisibleElement(target.value)) return startSearch();
  updateViewport();
  if (isNarrow() !== Boolean(sheet.value)) sheet.value = isNarrow() ? 'bottom' : undefined;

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
  document.documentElement.style.setProperty('--guide-bubble-left', `${bubble.left}px`);
  document.documentElement.style.setProperty('--guide-bubble-top', `${bubble.top}px`);
}

/** Search or follow once per frame, because pages scroll, load, and resize without a common event. */
function update(now: number): void {
  if (shownStep.value) follow(now);
  else search(now);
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
      frame = requestAnimationFrame(update);
    }
    startSearch();
  },
  { flush: 'post' },
);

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
