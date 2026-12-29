/** Page of the documentation with its address, such as `guide/settings` or `getting-started/`. */
export interface DocsPage {
  route: string;
  source: string;
}

/** File of an application that may contain an address of the documentation. */
export interface ApplicationFile {
  name: string;
  source: string;
}

/**
 * Convert the text of a heading to its anchor in the same way as VitePress.
 *
 * @param text - Heading without its leading `#` characters.
 * @returns The anchor without `#`.
 */
export function headingAnchor(text: string): string {
  const custom = /\{#([^}]+)\}\s*$/.exec(text);
  if (custom) return custom[1]!;
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .normalize('NFKD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^(\d)/, '_$1')
    .toLowerCase();
}

/**
 * Collect the anchors of all headings of a page.
 *
 * @param source - Markdown of the page.
 * @returns Anchors, of which repeated ones have a number.
 */
export function pageAnchors(source: string): Set<string> {
  const anchors = new Set<string>();
  const text = source.replace(/^( *)(```|~~~)[\s\S]*?^\1\2[^\S\n]*$/gm, '');
  for (const [, heading] of text.matchAll(/^#{1,6} +(.+?)[^\S\n]*$/gm)) {
    const anchor = headingAnchor(heading!);
    let unique = anchor;
    for (let index = 1; anchors.has(unique); index += 1) unique = `${anchor}-${index}`;
    anchors.add(unique);
  }
  return anchors;
}

/**
 * Check that a page and its section exist.
 *
 * @param target - Address below the documentation, such as `guide/settings#profile`.
 * @param pages - All pages of the documentation.
 * @returns A description of the problem, or undefined for a valid address.
 */
function targetProblem(target: string, pages: DocsPage[]): string | undefined {
  const [route = '', section] = target.split('#');
  const page = pages.find((candidate) => candidate.route === route);
  if (!page) return `page does not exist: ${route}`;
  if (section !== undefined && !pageAnchors(page.source).has(section)) {
    return `section does not exist: ${route}#${section}`;
  }
  return undefined;
}

/**
 * Check the links from the application to the documentation.
 *
 * @param links - Address below the documentation for each area.
 * @param pages - All pages of the documentation.
 * @returns One message for each broken link.
 */
export function checkApplicationLinks(links: Record<string, string>, pages: DocsPage[]): string[] {
  return Object.entries(links).flatMap(([area, target]) => {
    const problem = targetProblem(target, pages) ?? (target.includes('#') ? undefined : 'section is missing');
    return problem ? [`docs-links.ts: ${area}: ${problem}`] : [];
  });
}

/**
 * Find addresses of the documentation outside of the map in `docs-links.ts`.
 *
 * @param files - Files of the application, without the map itself.
 * @param url - Address of the documentation.
 * @returns One message for each file with an address of its own.
 */
export function checkForeignAddresses(files: ApplicationFile[], url: string): string[] {
  const { host, pathname } = new URL(url);
  const address = `${host}${pathname.replace(/\/$/, '')}`;
  return files
    .filter(({ source }) => source.includes(address))
    .map(({ name }) => `${name}: use docs-links.ts instead of an address of the documentation`);
}

/**
 * Check the links between the pages of the documentation, including their sections.
 *
 * @param pages - All pages of the documentation.
 * @returns One message for each broken link.
 */
export function checkPageLinks(pages: DocsPage[]): string[] {
  return pages.flatMap(({ route, source }) =>
    [...source.matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)\)/g)].flatMap(([, link]) => {
      if (/^[a-z]+:/i.test(link!)) return [];
      const { hash, pathname } = new URL(link!, `https://docs.test/${route}`);
      const problem = targetProblem(`${pathname.slice(1)}${hash}`, pages);
      return problem ? [`${route || 'index'}: ${problem}`] : [];
    }),
  );
}
