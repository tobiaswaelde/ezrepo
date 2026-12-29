import type { ProviderType } from '~/types/api/resources';

const settingsPaths: Readonly<Record<ProviderType, string>> = {
  FORGEJO: '/settings/hooks',
  GITEA: '/settings/hooks',
  GITHUB: '/settings/hooks',
  GITLAB: '/-/hooks',
};

/**
 * Return the page of a provider where the user manages the webhooks of a repository.
 *
 * @param repositoryUrl - Address of the repository at the provider.
 * @param providerType - Provider that hosts the repository.
 * @returns The address of the page.
 */
export function getWebhookSettingsUrl(repositoryUrl: string, providerType: ProviderType): string {
  return `${repositoryUrl.replace(/\/$/u, '')}${settingsPaths[providerType]}`;
}
