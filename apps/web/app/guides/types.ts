import type { DocsArea } from '~/util/docs-links';

/** One explanation of a guide, with the element that it points to. */
export interface GuideStep {
  /**
   * What continues the guide: the button of the bubble, a click on the target, or a condition that the application
   * reports, for example an open dialog.
   */
  advance?: 'button' | 'click' | 'condition';
  /** Optional documentation page for more details. */
  docs?: Exclude<DocsArea, 'databaseUpdate'>;
  /** What happens when the target is missing: show the explanation in the center, or leave out the step. */
  fallback?: 'center' | 'skip';
  /** Value of `data-guide` on the explained element. Without it, the bubble is in the center. */
  target?: string;
  /** Part of the locale keys `guides.steps.<text>.title` and `guides.steps.<text>.description`. */
  text: string;
}

/** Explanation of one page or workflow. */
export interface GuideDefinition {
  key: string;
  steps: readonly GuideStep[];
}
