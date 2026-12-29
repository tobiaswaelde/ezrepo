import type { AccessLevel } from '~/util/access';
import type { DocsArea } from '~/util/docs-links';

/** One explanation of a guide, with the element that it points to. */
export interface GuideStep {
  /** Lowest role that sees the step, for example for an action of managers. */
  access?: AccessLevel;
  /** What continues the guide: the button of the bubble (default), or a click on the target. */
  advance?: 'button' | 'click';
  /** Optional documentation page for more details. */
  docs?: Exclude<DocsArea, 'databaseUpdate'>;
  /** What happens when the target is missing: show the explanation in the center (default), or leave out the step. */
  fallback?: 'center' | 'skip';
  /** Part of a table instead of the whole table. A row exists only if the table has entries. */
  part?: 'header' | 'row';
  /** Value of `data-guide` on the explained element. Without it, the bubble is in the center. */
  target?: string;
  /** Part of the locale keys `guides.steps.<text>.title` and `guides.steps.<text>.description`. */
  text: string;
}

/** Explanation of one page or workflow. The access to its page also decides who can use the guide. */
export interface GuideDefinition {
  /** Key that the API stores. Its list of keys must contain it. */
  key: string;
  /** Page of the guide. A parameter such as `:id` needs an entry, and `:id?` is optional. */
  route: string;
  steps: readonly GuideStep[];
  /** Locale key of the name in the help window. Pages use their own title. */
  title: string;
  /** Locale key of the short description in the help window. */
  description: string;
  /** Higher after important changes, so that the help window marks the guide as updated. */
  version: number;
}
