import { tableToolsStep } from './shared';
import type { GuideDefinition } from './types';

/**
 * Build the guide for one kind of security alerts. All kinds share the layout of their page.
 *
 * @param key - Key of the guide.
 * @param route - Page of this kind.
 * @param title - Locale key of the page title.
 * @returns The definition of the guide.
 */
function createAlertGuide(key: string, route: string, title: string): GuideDefinition {
  return {
    description: 'securityAlerts.description',
    key,
    route,
    steps: [
      { target: 'alert-summary', text: 'alerts.summary' },
      { target: 'alert-search', text: 'alerts.search' },
      { fallback: 'skip', part: 'row', target: 'table', text: 'alerts.row' },
      tableToolsStep,
    ],
    title,
    version: 1,
  };
}

/** Guides for the pages of the security alerts. */
export const alertGuides: readonly GuideDefinition[] = [
  createAlertGuide('alerts-dependencies', '/alerts/dependencies', 'securityAlerts.kindTitles.DEPENDENCY'),
  createAlertGuide('alerts-code', '/alerts/code', 'securityAlerts.kindTitles.CODE'),
  createAlertGuide('alerts-secrets', '/alerts/secrets', 'securityAlerts.kindTitles.SECRET'),
];
