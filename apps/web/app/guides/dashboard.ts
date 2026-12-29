import type { GuideDefinition } from './types';

/** Guide for the dashboard, which also explains the navigation, the search, and the help window. */
export const dashboardGuide: GuideDefinition = {
  description: 'dashboard.description',
  key: 'dashboard',
  route: '/',
  steps: [
    { target: 'navigation', text: 'dashboard.navigation' },
    { target: 'search', text: 'dashboard.search' },
    { target: 'dashboard-summary', text: 'dashboard.summary' },
    { target: 'dashboard-period', text: 'dashboard.period' },
    { target: 'user-menu', text: 'dashboard.help' },
  ],
  title: 'layout.dashboard',
  version: 1,
};
