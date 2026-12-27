import { fixesAlert } from './security-update.js';

const update = { currentVersion: '1.2.0', manager: 'npm', newVersion: '1.3.0', packageName: 'example' };
const alert = { ecosystem: 'npm', fixedVersion: '1.2.5', packageName: 'example' };

describe('fixesAlert', () => {
  it.each([
    ['the new version contains the fix', {}, {}, true],
    ['the new version is the fixed version', { newVersion: 'v1.2.5' }, {}, true],
    ['the ecosystem is unknown', { manager: 'custom.regex' }, {}, true],
    ['the provider reports no ecosystem', {}, { ecosystem: null }, true],
    ['the new version is still vulnerable', { newVersion: '1.2.4' }, {}, false],
    ['the current version is already fixed', { currentVersion: '1.2.5' }, {}, false],
    ['the new version is only a prerelease of the fix', { newVersion: '1.2.5-beta.1' }, {}, false],
    ['no fixed version exists', {}, { fixedVersion: null }, false],
    ['the version cannot be compared', { newVersion: 'latest' }, {}, false],
    ['the package differs', { packageName: 'other' }, {}, false],
    ['the ecosystem differs', { manager: 'github-actions' }, {}, false],
  ])('when %s', (_, updateOverrides, alertOverrides, expected) => {
    expect(fixesAlert({ ...update, ...updateOverrides }, { ...alert, ...alertOverrides })).toBe(expected);
  });
});
