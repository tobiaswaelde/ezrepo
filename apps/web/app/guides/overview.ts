import { tableToolsStep } from './shared';
import type { GuideDefinition } from './types';

/** Guide for the inbox. On a phone, the list and the details are separate pages. */
export const inboxGuide: GuideDefinition = {
  description: 'guides.pages.inbox.description',
  key: 'inbox',
  route: '/inbox/:id?',
  steps: [
    { fallback: 'skip', target: 'inbox-views', text: 'inbox.views' },
    { fallback: 'skip', target: 'inbox-filters', text: 'inbox.filters' },
    { fallback: 'skip', target: 'inbox-row', text: 'inbox.row' },
    { fallback: 'skip', target: 'inbox-details', text: 'inbox.details' },
  ],
  title: 'inbox.title',
  version: 1,
};

/** Guide for all workflow runs. */
export const workflowRunsGuide: GuideDefinition = {
  description: 'workflowRuns.description',
  key: 'workflow-runs',
  route: '/workflow-runs',
  steps: [
    { part: 'header', target: 'table', text: 'workflowRuns.list' },
    { fallback: 'skip', part: 'row', target: 'table', text: 'workflowRuns.row' },
    tableToolsStep,
  ],
  title: 'workflowRuns.title',
  version: 1,
};

/** Guide for workflows that wait for an approval at the provider. */
export const awaitingApprovalGuide: GuideDefinition = {
  description: 'awaitingApproval.description',
  key: 'awaiting-approval',
  route: '/workflows/awaiting-approval',
  steps: [
    { target: 'approval-notice', text: 'awaitingApproval.notice' },
    { fallback: 'skip', part: 'row', target: 'table', text: 'awaitingApproval.row' },
    tableToolsStep,
  ],
  title: 'awaitingApproval.title',
  version: 1,
};

/** Guide for workflows whose latest run failed. */
export const needsAttentionGuide: GuideDefinition = {
  description: 'needsAttention.description',
  key: 'needs-attention',
  route: '/workflow-runs/needs-attention',
  steps: [{ part: 'header', target: 'table', text: 'needsAttention.list' }, tableToolsStep],
  title: 'needsAttention.title',
  version: 1,
};

/** Guide for the list of issues. */
export const issuesGuide: GuideDefinition = {
  description: 'issues.description',
  key: 'issues',
  route: '/issues',
  steps: [
    { target: 'work-item-summary', text: 'workItems.summary' },
    { target: 'work-item-search', text: 'workItems.search' },
    { fallback: 'skip', part: 'row', target: 'table', text: 'workItems.row' },
    tableToolsStep,
  ],
  title: 'issues.title',
  version: 1,
};

/** Guide for the list of pull requests. */
export const pullRequestsGuide: GuideDefinition = {
  description: 'pullRequests.description',
  key: 'pull-requests',
  route: '/pull-requests',
  steps: [
    { target: 'work-item-summary', text: 'pullRequests.summary' },
    { target: 'work-item-search', text: 'workItems.search' },
    { fallback: 'skip', part: 'row', target: 'table', text: 'workItems.row' },
    tableToolsStep,
  ],
  title: 'pullRequests.title',
  version: 1,
};

/** Guide for available package updates. */
export const packageUpdatesGuide: GuideDefinition = {
  description: 'packageUpdates.description',
  key: 'package-updates',
  route: '/updates',
  steps: [
    { target: 'update-summary', text: 'packageUpdates.summary' },
    { part: 'header', target: 'table', text: 'packageUpdates.list' },
    {
      access: 'MANAGER',
      docs: 'packageUpdates',
      fallback: 'skip',
      target: 'update-approve',
      text: 'packageUpdates.approve',
    },
    { fallback: 'skip', target: 'update-requests', text: 'packageUpdates.requests' },
    tableToolsStep,
  ],
  title: 'packageUpdates.title',
  version: 1,
};

/** Guide for one approved update. */
export const updateRequestGuide: GuideDefinition = {
  description: 'guides.pages.updateRequest.description',
  key: 'update-request',
  route: '/updates/:id',
  steps: [
    { docs: 'packageUpdates', target: 'update-status', text: 'updateRequest.status' },
    { target: 'update-items', text: 'updateRequest.items' },
    { target: 'update-history', text: 'updateRequest.history' },
  ],
  title: 'guides.pages.updateRequest.title',
  version: 1,
};
