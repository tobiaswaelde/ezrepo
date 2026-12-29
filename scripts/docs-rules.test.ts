import assert from 'node:assert/strict';
import test from 'node:test';

import {
  checkApplicationLinks,
  checkForeignAddresses,
  checkPageLinks,
  headingAnchor,
  pageAnchors,
  type DocsPage,
} from './docs-rules.js';

const pages: DocsPage[] = [
  { route: 'guide/settings', source: '# Settings\n\n## Profile\n\n[Tokens](./tokens#create-a-token)\n' },
  { route: 'guide/tokens', source: '# Tokens\n\n## Create a token\n\n[Back](/guide/settings)\n' },
  { route: 'start/', source: '# Start\n\n[Profile](../guide/settings#profile) and [web](https://example.com/#x)\n' },
];

test('creates the same anchors as VitePress', () => {
  assert.equal(headingAnchor('Users, roles, and repository access'), 'users-roles-and-repository-access');
  assert.equal(headingAnchor('1. Register the runner'), '_1-register-the-runner');
  assert.equal(headingAnchor('Version {#version-information}'), 'version-information');
  assert.deepEqual(
    [...pageAnchors('# A\n\n## Set up\n\n```bash\n# comment\n```\n\n## Set up\n')],
    ['a', 'set-up', 'set-up-1'],
  );
});

test('accepts links to existing sections', () => {
  assert.deepEqual(checkApplicationLinks({ profile: 'guide/settings#profile' }, pages), []);
  assert.deepEqual(checkPageLinks(pages), []);
});

test('names links of the application to missing pages and sections', () => {
  assert.deepEqual(
    checkApplicationLinks({ help: 'guide/help#guides', password: 'guide/settings#password', users: 'start/' }, pages),
    [
      'docs-links.ts: help: page does not exist: guide/help',
      'docs-links.ts: password: section does not exist: guide/settings#password',
      'docs-links.ts: users: section is missing',
    ],
  );
});

test('names broken links between pages', () => {
  const broken = { route: 'guide/broken', source: '[One](./settings#name) [Two](../nowhere) [Three](#four)' };
  assert.deepEqual(checkPageLinks([...pages, broken]), [
    'guide/broken: section does not exist: guide/settings#name',
    'guide/broken: page does not exist: nowhere',
    'guide/broken: section does not exist: guide/broken#four',
  ]);
});

test('finds addresses outside of the map', () => {
  const files = [
    { name: 'banner.vue', source: 'to="https://example.github.io/ezrepo/deployment"' },
    { name: 'footer.vue', source: ':to="documentationUrl"' },
  ];
  assert.deepEqual(checkForeignAddresses(files, 'https://example.github.io/ezrepo/'), [
    'banner.vue: use docs-links.ts instead of an address of the documentation',
  ]);
});
