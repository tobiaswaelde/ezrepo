import { describe, expect, it } from 'vitest';

import { queryLocalRows } from './local-table';

const rows = [
  { id: '1', name: 'project-10', owner: 'acme', tracked: false },
  { id: '2', name: 'project-2', owner: null, tracked: true },
  { id: '3', name: 'Alpha', owner: 'zeta', tracked: false },
  { id: '4', name: 'beta', owner: 'acme', tracked: true },
];

/** Read the identifiers of the answered rows. */
function ids(url: string): unknown[] {
  return queryLocalRows(url, rows).items.map(({ id }) => id);
}

describe('queryLocalRows', () => {
  it('keeps the given order and shows all rows at once', () => {
    expect(ids('/local?page=1&perPage=1&orderBy[0][id]=desc')).toEqual(['1', '2', '3', '4']);
    expect(queryLocalRows('/local', rows).meta).toEqual({ itemCount: 4, page: 1, pageCount: 1 });
  });

  it('sorts text and numbers in natural order with empty values at the end', () => {
    expect(ids('/local?orderBy[0][name]=asc&orderBy[1][id]=asc')).toEqual(['3', '4', '2', '1']);
    expect(ids('/local?orderBy[0][owner]=asc&orderBy[1][name]=desc')).toEqual(['1', '4', '3', '2']);
  });

  it('counts groups and keeps the type of their values', () => {
    const answer = (field: string, order: string) =>
      queryLocalRows(`/local/group-by?by[0]=${field}&orderBy[${field}]=${order}&skip=0&take=9`, rows).items;

    expect(answer('owner', 'asc')).toEqual([
      { _count: { _all: 2 }, owner: 'acme' },
      { _count: { _all: 1 }, owner: 'zeta' },
      { _count: { _all: 1 }, owner: null },
    ]);
    expect(answer('tracked', 'desc')).toEqual([
      { _count: { _all: 2 }, tracked: true },
      { _count: { _all: 2 }, tracked: false },
    ]);
  });

  it('selects the rows of nested groups', () => {
    const select = (where: object) => ids(`/local?where=${encodeURIComponent(JSON.stringify(where))}`);

    expect(select({ AND: [{ owner: { equals: 'acme' } }, { tracked: { equals: true } }] })).toEqual(['4']);
    expect(select({ owner: { equals: null } })).toEqual(['2']);
  });
});
