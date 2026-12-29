/** Address of the public ezRepo documentation. */
export const documentationUrl = 'https://tobiaswaelde.github.io/ezrepo/';

/**
 * Page and section of the documentation for each area of the application.
 *
 * This is the only place with addresses of the documentation. `pnpm docs:check` verifies every entry.
 */
export const docsLinks = {
  aiRepair: 'guide/package-updates#allow-an-ai-repair',
  apiTokens: 'guide/api-tokens#create-a-token',
  automation: 'guide/automation#how-it-works',
  browserPush: 'notifications#browser-push',
  databaseUpdate: 'deployment#database-update-missing',
  guides: 'guide/help#guides',
  mcpAdministration: 'mcp#token-administration',
  mcpTokens: 'mcp#create-an-access-token',
  members: 'repositories#members-and-profile-pictures',
  notificationChannels: 'notifications#delivery-and-digests',
  packageUpdates: 'guide/package-updates#prepare-the-repository',
  password: 'authentication#change-your-password',
  profile: 'guide/settings#profile',
  providerAccounts: 'guide/administration#provider-accounts',
  providerOauth: 'provider-oauth#register-oauth-applications',
  repository: 'guide/repositories-notifications#configure-repositories',
  runners: 'guide/package-updates#set-up-the-runner',
  singleSignOn: 'authentication#openid-connect-single-sign-on',
  statusLabels: 'guide/automation#status-labels',
  systemSettings: 'guide/settings#system-settings',
  users: 'guide/administration#users-roles-and-repository-access',
  webhook: 'provider-webhooks#configure-a-repository-webhook',
  workflowFilters: 'repositories#workflow-filters',
} as const;

/** Area of the application with its own section in the documentation. */
export type DocsArea = keyof typeof docsLinks;

/**
 * Build the address of the section that describes an area.
 *
 * @param area - Area of the application.
 * @returns The public address with the section.
 */
export function docsUrl(area: DocsArea): string {
  return `${documentationUrl}${docsLinks[area]}`;
}
