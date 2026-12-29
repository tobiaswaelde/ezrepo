/** Characters that a text needs before ezRepo searches for it. */
export const globalSearchMinimumLength = 2;

/** Input of the search in the form that the resource lists understand. */
export interface GlobalSearchQuery {
  /** Whether the input names an issue or pull request, for example `#264` or `264`. */
  isNumber: boolean;
  term: string;
}

/**
 * Read the input of the search.
 *
 * @param input - Text that the user entered.
 * @returns The search term without a leading number sign, and whether it is a number.
 */
export function parseGlobalSearchQuery(input: string): GlobalSearchQuery {
  const text = input.trim();
  const number = /^#?(\d+)$/.exec(text)?.[1];
  return { isNumber: number !== undefined, term: number ?? text };
}

/**
 * Remove repeated entries and put the entries with exactly the searched number first.
 *
 * @param items - Entries in the order of their relevance.
 * @param number - Searched number.
 * @returns Every entry once, exact numbers first.
 */
export function preferExactNumber<T extends { id: string; number: string }>(items: T[], number: string): T[] {
  const unique = [...new Map(items.map((item) => [item.id, item])).values()];
  return [...unique.filter((item) => item.number === number), ...unique.filter((item) => item.number !== number)];
}
