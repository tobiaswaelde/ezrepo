const maximumSource = 4_000;
const maximumLength = 200;

/**
 * Shorten a Markdown description to the plain text of its beginning.
 *
 * @param markdown - Description of an issue or pull request.
 * @returns At most 200 characters without Markdown and HTML markup.
 */
export function createMarkdownExcerpt(markdown: string | null): string {
  const text = (markdown ?? '')
    .slice(0, maximumSource)
    .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
    .replace(/<\/?[a-z][^<>]*>/gi, ' ')
    .replace(/!\[([^[\]]*)\]\([^()\s]*(?:\s[^()]*)?\)/g, ' ')
    .replace(/\[([^[\]]*)\]\([^()\s]*(?:\s[^()]*)?\)/g, '$1')
    .replace(/^[ \t]*(?:```|~~~).*$/gm, ' ')
    .replace(/^[ \t]*(?:#{1,6}|>|[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/gm, '')
    .replace(/^[ \t]*(?:[-*_=|:][ \t]*){3,}$/gm, ' ')
    .replace(/\*\*|__|~~|[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maximumLength) return text;
  // Whole code points keep emoji intact.
  return `${[...text]
    .slice(0, maximumLength - 1)
    .join('')
    .trimEnd()}…`;
}
