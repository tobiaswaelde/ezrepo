import type { GuideDefinition } from './types';

/** Guide for the personal settings. Users of single sign-on have no profile and no password here. */
export const settingsGuide: GuideDefinition = {
  description: 'settings.description',
  key: 'settings',
  route: '/admin/settings',
  steps: [
    { target: 'settings-tabs', text: 'settings.tabs' },
    { docs: 'profile', fallback: 'skip', target: 'settings-profile', text: 'settings.profile' },
    { docs: 'password', fallback: 'skip', target: 'settings-password', text: 'settings.password' },
  ],
  title: 'layout.settings',
  version: 1,
};
