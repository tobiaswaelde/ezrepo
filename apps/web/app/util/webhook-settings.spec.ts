import { describe, expect, it } from 'vitest';

import { getWebhookSettingsUrl } from './webhook-settings';

describe('getWebhookSettingsUrl', () => {
  it.each([
    ['GITHUB', 'https://github.com/acme/app', 'https://github.com/acme/app/settings/hooks'],
    ['GITLAB', 'https://gitlab.com/group/sub/app/', 'https://gitlab.com/group/sub/app/-/hooks'],
    ['FORGEJO', 'https://codeberg.org/acme/app', 'https://codeberg.org/acme/app/settings/hooks'],
    ['GITEA', 'https://git.example.com/acme/app', 'https://git.example.com/acme/app/settings/hooks'],
  ] as const)('opens the webhooks of %s', (provider, url, expected) => {
    expect(getWebhookSettingsUrl(url, provider)).toBe(expected);
  });
});
