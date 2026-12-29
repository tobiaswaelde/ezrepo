import createDOMPurify from 'dompurify';
import { marked } from 'marked';

const allowedTags = [
  ...['a', 'b', 'blockquote', 'br', 'code', 'dd', 'del', 'details', 'div', 'dl', 'dt', 'em', 'h1', 'h2', 'h3', 'h4'],
  ...['h5', 'h6', 'hr', 'i', 'img', 'input', 'ins', 'kbd', 'li', 'ol', 'p', 'pre', 'q', 's', 'samp', 'span', 'strike'],
  ...['strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'tt', 'ul', 'var'],
];
const layoutAttributes = ['align', 'checked', 'colspan', 'disabled', 'height', 'rowspan', 'start', 'type', 'width'];
const sanitizer = createDOMPurify(window);

// Task lists are the only use of input elements. They only show their state.
sanitizer.addHook('afterSanitizeAttributes', (node) => {
  if (node.nodeName !== 'INPUT') return;
  node.setAttribute('type', 'checkbox');
  node.setAttribute('disabled', '');
});

/**
 * Convert the Markdown of a provider to HTML that is safe to show.
 *
 * Supports the HTML that GitHub allows in descriptions, for example collapsed sections. Scripts, forms, styles, embedded
 * pages, and links other than web and email addresses are removed.
 *
 * @param source - Untrusted Markdown with optional HTML.
 * @returns Sanitized HTML with all sections collapsed.
 */
export function renderSafeMarkdown(source: string): string {
  return sanitizer.sanitize(marked.parse(source, { async: false }), {
    ADD_URI_SAFE_ATTR: layoutAttributes,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    ALLOWED_ATTR: ['alt', 'href', 'src', 'title', ...layoutAttributes],
    ALLOWED_TAGS: allowedTags,
    ALLOWED_URI_REGEXP: /^(?:https?:\/\/|mailto:)/i,
  });
}
