import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

import { docsLinks, documentationUrl } from '../apps/web/app/util/docs-links.js';
import { checkApplicationLinks, checkForeignAddresses, checkPageLinks } from './docs-rules.js';

const root = resolve('docs');
const application = resolve('apps/web');
const config = readFileSync(resolve(root, '.vitepress/config.mts'), 'utf8');

function markdownFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === '.vitepress' || entry.name === 'public') return [];
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? markdownFiles(path) : entry.name.endsWith('.md') ? [path] : [];
  });
}

function routeFor(file: string): string {
  let path = relative(root, file).split(sep).join('/').replace(/\.md$/, '');
  if (path === 'index') return '/';
  if (path.endsWith('/index')) path = `${path.slice(0, -'/index'.length)}/`;
  return `/${path}`;
}

/** List the source files of the web application except for the map of links itself. */
function applicationFiles(): string[] {
  return ['app', 'i18n'].flatMap((directory) =>
    readdirSync(resolve(application, directory), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(?:json|ts|vue)$/.test(entry.name) && entry.name !== 'docs-links.ts')
      .map((entry) => resolve(entry.parentPath, entry.name)),
  );
}

const files = markdownFiles(root);
const errors: string[] = [];

if (!config.includes("lang: 'en-US'")) errors.push('VitePress must use en-US as its documentation locale');

for (const file of files) {
  const name = relative(root, file).split(sep).join('/');
  const source = readFileSync(file, 'utf8');
  const frontmatter = source.match(/^---\n([\s\S]*?)\n---/);
  if (!frontmatter || !/^title:\s*.+$/m.test(frontmatter[1]) || !/^description:\s*.+$/m.test(frontmatter[1])) {
    errors.push(`${name}: required title and description frontmatter is missing`);
  }

  for (const image of source.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)) {
    if (!image[1].trim()) errors.push(`${name}: image is missing alternative text`);
    if (image[2].startsWith('/') && !existsSync(resolve(root, 'public', image[2].slice(1)))) {
      errors.push(`${name}: image does not exist: ${image[2]}`);
    }
  }

  if (/<img\b(?![^>]*\balt=)[^>]*>/i.test(source)) errors.push(`${name}: HTML image is missing alt`);
  if (/\b(?:TODO|TBD)\b/.test(source)) errors.push(`${name}: unresolved placeholder`);

  const route = routeFor(file);
  if (!['/', '/404'].includes(route) && !config.includes(`link: '${route}'`)) {
    errors.push(`${name}: page is not linked from the VitePress navigation`);
  }
}

const pages = files.map((file) => ({ route: routeFor(file).slice(1), source: readFileSync(file, 'utf8') }));
errors.push(
  ...checkPageLinks(pages),
  ...checkApplicationLinks(docsLinks, pages),
  ...checkForeignAddresses(
    applicationFiles().map((file) => ({ name: relative(resolve(), file), source: readFileSync(file, 'utf8') })),
    documentationUrl,
  ),
);

for (const [, link] of config.matchAll(/link: '\/([^']*)'/g)) {
  if (!pages.some(({ route }) => route === link)) errors.push(`config.mts: page does not exist: ${link}`);
}

if (errors.length) throw new Error(`Documentation quality check failed:\n- ${errors.join('\n- ')}`);
process.stdout.write(
  `Documentation quality check passed (${files.length} US English pages, ${Object.keys(docsLinks).length} links from the application).\n`,
);
