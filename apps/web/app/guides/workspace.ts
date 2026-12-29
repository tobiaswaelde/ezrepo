import { tableToolsStep } from './shared';
import type { GuideDefinition } from './types';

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
