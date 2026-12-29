import { settingsGuide } from './administration';
import { dashboardGuide } from './dashboard';
import { setupGuide } from './setup';
import type { GuideDefinition } from './types';
import { repositoriesGuide, repositoryDetailsGuide } from './workspace';

/** Guides for single pages in the order of the navigation. */
export const pageGuides: readonly GuideDefinition[] = [
  dashboardGuide,
  repositoriesGuide,
  repositoryDetailsGuide,
  settingsGuide,
];

/** All guides in the order of the help window. */
export const guides: readonly GuideDefinition[] = [setupGuide, ...pageGuides];
