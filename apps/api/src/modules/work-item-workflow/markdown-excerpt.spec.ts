import { createMarkdownExcerpt } from './markdown-excerpt.js';

describe('createMarkdownExcerpt', () => {
  it.each([
    [null, ''],
    ['## Problem\r\n\r\nThe **export** button does `nothing`.', 'Problem The export button does nothing.'],
    ['<!-- template -->\n- [ ] First\n- [x] Second\n1. Third', 'First Second Third'],
    ['![logo](https://a.test/x.png) See [the docs](https://a.test "Docs").', 'See the docs.'],
    ['```ts\nconst a_b = 1;\n```', 'const a_b = 1;'],
    ['<details><summary>More</summary>\n\nText</details>', 'More Text'],
    ['> Quote\n\n---\n\nEnd', 'Quote End'],
    ['Before <!-- never closed', 'Before'],
  ])('reads %j as plain text', (markdown, expected) => {
    expect(createMarkdownExcerpt(markdown)).toBe(expected);
  });

  it('shortens long descriptions', () => {
    const excerpt = createMarkdownExcerpt('word '.repeat(2_000));
    expect(excerpt).toHaveLength(200);
    expect(excerpt.endsWith('…')).toBe(true);
  });

  it('handles hostile input quickly', () => {
    const start = performance.now();
    for (const pattern of ['[', '![', '<!--', '<a ', '- ', '](', '* '])
      createMarkdownExcerpt(pattern.repeat(100_000 / pattern.length));
    expect(performance.now() - start).toBeLessThan(1_000);
  });
});
