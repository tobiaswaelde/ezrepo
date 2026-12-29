import type { SetupProgress } from '~/types/api/guides';
import type { AccessLevel } from '~/util/access';
import type { DocsArea } from '~/util/docs-links';

/** Part of the setup that can be finished. */
export type SetupCondition = keyof Omit<SetupProgress, 'targetRepositoryId'>;

/** One explanation of a guide, with the element that it points to. */
export interface GuideStep {
  /** Lowest role that sees the step, for example for an action of managers. */
  access?: AccessLevel;
  /** What continues the guide: the button (default), a click on the target, or only the condition in `completedBy`. */
  advance?: 'button' | 'click' | 'condition';
  /** Setup progress that finishes the step. The guide leaves out finished steps. */
  completedBy?: SetupCondition;
  /** Optional documentation page for more details. */
  docs?: Exclude<DocsArea, 'databaseUpdate'>;
  /** What happens when the target is missing: show the explanation in the center (default), or leave out the step. */
  fallback?: 'center' | 'skip';
  /** Whether the target is a dialog. When it closes without a result, the guide goes back to the step that opens it. */
  inDialog?: boolean;
  /** Locale key of an additional button that goes to the last step. */
  lastStepLabel?: string;
  /** Pages to continue with after the guide. */
  links?: readonly { label: string; to: string }[];
  /** Locale key of the button that continues the guide. */
  nextLabel?: string;
  /** Part of a table instead of the whole table. A row exists only if the table has entries. */
  part?: 'header' | 'row';
  /** Locale key of the help that appears when the condition is not met after one minute. */
  problems?: string;
  /** Page of the step in a workflow. The guide opens it. */
  route?: string;
  /** Value of `data-guide` on the explained element. Without it, the bubble is in the center. */
  target?: string;
  /** Part of the locale keys `guides.steps.<text>.title` and `guides.steps.<text>.description`. */
  text: string;
}

/** Explanation of one page or workflow. The access to its page also decides who can use the guide. */
export interface GuideDefinition {
  /** Whether the steps lead across several pages. Such a guide pauses when the user leaves its current page. */
  isWorkflow?: boolean;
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
