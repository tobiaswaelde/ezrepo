import { defineConfig, type DefaultTheme } from 'vitepress';

const repository = 'https://github.com/tobiaswaelde/ezrepo';
const site = 'https://tobiaswaelde.github.io/ezrepo/';

const sidebar: DefaultTheme.SidebarItem[] = [
  {
    text: 'Get started',
    items: [
      { text: 'Before you begin', link: '/getting-started/' },
      { text: 'Deployment', link: '/deployment' },
      { text: 'Sign in and navigation', link: '/guide/sign-in-navigation' },
      { text: 'Help and guides', link: '/guide/help' },
    ],
  },
  {
    text: 'Use ezRepo',
    items: [
      { text: 'Tables and search', link: '/guide/tables-search' },
      { text: 'Dashboard', link: '/guide/dashboard' },
      { text: 'Inbox', link: '/guide/inbox' },
      { text: 'Workflow runs', link: '/guide/workflow-queues' },
      { text: 'Issues and pull requests', link: '/guide/issues-pull-requests' },
      { text: 'Package updates', link: '/guide/package-updates' },
      { text: 'Security alerts', link: '/guide/security-alerts' },
      { text: 'Repositories and notifications', link: '/guide/repositories-notifications' },
      { text: 'Jobs', link: '/guide/jobs' },
      { text: 'Settings', link: '/guide/settings' },
      { text: 'API tokens', link: '/guide/api-tokens' },
    ],
  },
  {
    text: 'Administer ezRepo',
    items: [
      { text: 'Accounts, users, and runners', link: '/guide/administration' },
      { text: 'Tracked repositories', link: '/repositories' },
      { text: 'Authentication', link: '/authentication' },
      { text: 'Notifications', link: '/notifications' },
      { text: 'Automation', link: '/guide/automation' },
      { text: 'Tokens for all repositories', link: '/guide/tokens' },
    ],
  },
  {
    text: 'Reference',
    items: [
      { text: 'Repository webhooks', link: '/provider-webhooks' },
      { text: 'Provider OAuth', link: '/provider-oauth' },
      { text: 'MCP access', link: '/mcp' },
      { text: 'Interface localization', link: '/localization' },
      { text: 'Troubleshooting', link: '/troubleshooting' },
    ],
  },
];

export default defineConfig({
  title: 'ezRepo',
  description: 'Documentation for the read-only workflow status dashboard for GitHub, GitLab, Forgejo, and Gitea.',
  lang: 'en-US',
  base: '/ezrepo/',
  cleanUrls: true,
  lastUpdated: true,
  sitemap: { hostname: site },
  head: [
    ['meta', { name: 'theme-color', content: '#3451b2' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'ezRepo' }],
    [
      'meta',
      {
        property: 'og:description',
        content: 'Documentation for the read-only workflow status dashboard for GitHub, GitLab, Forgejo, and Gitea.',
      },
    ],
  ],
  transformHead({ pageData }) {
    const relative = pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '');
    return [['link', { rel: 'canonical', href: new URL(relative, site).href }]];
  },
  themeConfig: {
    siteTitle: 'ezRepo',
    nav: [
      { text: 'Get started', link: '/getting-started/' },
      { text: 'Use', link: '/guide/tables-search' },
      { text: 'Administer', link: '/guide/administration' },
      { text: 'Reference', link: '/provider-webhooks' },
      { text: 'GitHub', link: repository },
    ],
    sidebar,
    outline: { label: 'On this page', level: [2, 3] },
    notFound: {
      title: 'Page not found',
      quote: 'The requested documentation page does not exist or has moved.',
      linkLabel: 'Go to the documentation home page',
      linkText: 'Home',
    },
    docFooter: { prev: 'Previous', next: 'Next' },
    lastUpdated: { text: 'Last updated' },
    editLink: { pattern: `${repository}/edit/main/docs/:path`, text: 'Edit this page' },
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: repository }],
  },
});
