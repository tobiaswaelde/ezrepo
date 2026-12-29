import { tableToolsStep } from './shared';
import type { GuideDefinition } from './types';

/** Guide for one repository. Only administrators see its settings. */
export const repositoryDetailsGuide: GuideDefinition = {
  description: 'guides.pages.repositoryDetails.description',
  key: 'repository-details',
  route: '/repositories/:id',
  steps: [
    { target: 'repository-sync', text: 'repositoryDetails.sync' },
    { target: 'repository-activity', text: 'repositoryDetails.activity' },
    { access: 'SYSTEM_ADMIN', docs: 'webhook', target: 'repository-webhook-tab', text: 'repositoryDetails.webhook' },
    {
      access: 'SYSTEM_ADMIN',
      docs: 'packageUpdates',
      target: 'repository-automation-tab',
      text: 'repositoryDetails.updates',
    },
    { access: 'SYSTEM_ADMIN', docs: 'members', target: 'repository-members-tab', text: 'repositoryDetails.members' },
  ],
  title: 'guides.pages.repositoryDetails.title',
  version: 2,
};

/** Guide for the list of repositories. */
export const repositoriesGuide: GuideDefinition = {
  description: 'repositories.description',
  key: 'repositories',
  route: '/repositories',
  steps: [
    { part: 'header', target: 'table', text: 'repositories.list' },
    { access: 'SYSTEM_ADMIN', docs: 'repository', target: 'repository-add', text: 'repositories.add' },
    { fallback: 'skip', part: 'row', target: 'table', text: 'repositories.row' },
    tableToolsStep,
  ],
  title: 'layout.repositories',
  version: 1,
};

/** Guide for the synchronization jobs. */
export const jobsGuide: GuideDefinition = {
  description: 'jobs.description',
  key: 'jobs',
  route: '/jobs',
  steps: [
    { target: 'jobs-summary', text: 'jobs.summary' },
    { access: 'SYSTEM_ADMIN', target: 'jobs-start', text: 'jobs.start' },
    { part: 'header', target: 'table', text: 'jobs.list' },
    tableToolsStep,
  ],
  title: 'jobs.title',
  version: 1,
};
