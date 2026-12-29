import { settingsGuide } from './administration';
import { dashboardGuide } from './dashboard';
import {
  awaitingApprovalGuide,
  inboxGuide,
  issuesGuide,
  needsAttentionGuide,
  packageUpdatesGuide,
  pullRequestsGuide,
  updateRequestGuide,
  workflowRunsGuide,
} from './overview';
import { setupGuide } from './setup';
import type { GuideDefinition } from './types';
import { jobsGuide, repositoriesGuide, repositoryDetailsGuide } from './workspace';

/** Guides for single pages in the order of the navigation. */
export const pageGuides: readonly GuideDefinition[] = [
  dashboardGuide,
  inboxGuide,
  workflowRunsGuide,
  awaitingApprovalGuide,
  needsAttentionGuide,
  issuesGuide,
  pullRequestsGuide,
  packageUpdatesGuide,
  updateRequestGuide,
  repositoriesGuide,
  repositoryDetailsGuide,
  jobsGuide,
  settingsGuide,
];

/** All guides in the order of the help window. */
export const guides: readonly GuideDefinition[] = [setupGuide, ...pageGuides];
