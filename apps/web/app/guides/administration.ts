import { tableToolsStep } from './shared';
import type { GuideDefinition } from './types';

/** Guide for the notification channels and the own browser. */
export const notificationsGuide: GuideDefinition = {
  description: 'notifications.description',
  key: 'notifications',
  route: '/notifications',
  steps: [
    { docs: 'browserPush', target: 'browser-push', text: 'notifications.push' },
    { access: 'SYSTEM_ADMIN', docs: 'notificationChannels', target: 'channel-add', text: 'notifications.add' },
    { part: 'header', target: 'table', text: 'notifications.list' },
    tableToolsStep,
  ],
  title: 'notifications.title',
  version: 1,
};

/** Guide for the delivery history of notifications. */
export const notificationHistoryGuide: GuideDefinition = {
  description: 'guides.pages.notificationHistory.description',
  key: 'notification-history',
  route: '/notifications/history',
  steps: [
    { docs: 'notificationChannels', part: 'header', target: 'table', text: 'notificationHistory.list' },
    { fallback: 'skip', part: 'row', target: 'table', text: 'notificationHistory.row' },
    tableToolsStep,
  ],
  title: 'notifications.tabs.history',
  version: 1,
};

/** Guide for the provider accounts. */
export const providersGuide: GuideDefinition = {
  description: 'providers.description',
  key: 'providers',
  route: '/admin/providers',
  steps: [
    { docs: 'providerAccounts', target: 'provider-add', text: 'providers.add' },
    { part: 'header', target: 'table', text: 'providers.list' },
    { fallback: 'skip', part: 'row', target: 'table', text: 'providers.row' },
    tableToolsStep,
  ],
  title: 'providers.title',
  version: 1,
};

/** Guide for the user accounts. */
export const usersGuide: GuideDefinition = {
  description: 'users.description',
  key: 'users',
  route: '/admin/users',
  steps: [
    { docs: 'users', part: 'header', target: 'table', text: 'users.list' },
    { fallback: 'skip', part: 'row', target: 'table', text: 'users.row' },
    tableToolsStep,
  ],
  title: 'users.title',
  version: 1,
};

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

/** Guide for the API tokens. */
export const apiTokensGuide: GuideDefinition = {
  description: 'apiTokens.description',
  key: 'settings-api-tokens',
  route: '/admin/settings/api-tokens',
  steps: [
    { docs: 'apiTokens', target: 'api-token-create', text: 'apiTokens.create' },
    { target: 'api-tokens', text: 'apiTokens.list' },
  ],
  title: 'apiTokens.title',
  version: 1,
};

/** Guide for the access of AI assistants. */
export const mcpGuide: GuideDefinition = {
  description: 'mcp.description',
  key: 'settings-mcp',
  route: '/admin/settings/mcp',
  steps: [
    { docs: 'mcpTokens', target: 'mcp-token-create', text: 'mcp.create' },
    { target: 'mcp-tokens', text: 'mcp.list' },
  ],
  title: 'mcp.title',
  version: 1,
};

/** Guide for single sign-on. */
export const authenticationGuide: GuideDefinition = {
  description: 'settings.oidc.description',
  key: 'settings-authentication',
  route: '/admin/settings/authentication',
  steps: [
    { docs: 'singleSignOn', target: 'oidc-enable', text: 'authentication.enable' },
    { docs: 'singleSignOn', target: 'oidc-callback', text: 'authentication.callback' },
    { docs: 'singleSignOn', target: 'oidc-groups', text: 'authentication.groups' },
  ],
  title: 'settings.tabs.authentication',
  version: 1,
};

/** Guide for the runners. */
export const runnersGuide: GuideDefinition = {
  description: 'runners.description',
  key: 'settings-runners',
  route: '/admin/settings/runners',
  steps: [
    { docs: 'runners', target: 'runner-create', text: 'runners.create' },
    { target: 'runners', text: 'runners.list' },
  ],
  title: 'runners.title',
  version: 1,
};

/** Guide for the settings of the whole installation. */
export const systemSettingsGuide: GuideDefinition = {
  description: 'settings.generalDescription',
  key: 'settings-system',
  route: '/admin/settings/system',
  steps: [
    { docs: 'systemSettings', target: 'system-retention', text: 'system.retention' },
    { target: 'system-date-format', text: 'system.dateFormat' },
    { docs: 'statusLabels', target: 'system-status-labels', text: 'system.statusLabels' },
    { target: 'setup-card', text: 'system.setup' },
  ],
  title: 'settings.tabs.system',
  version: 1,
};
