import { BadRequestException } from '@nestjs/common';

import { scalarField, workItemStateField } from '../grouping/group-fields.js';
import { ListQueryPipe } from './list-query.pipe.js';

const pipe = new ListQueryPipe([
  'assignees.actor.username',
  'location',
  'providerUpdatedAt',
  'repository.name',
  'repository.providerAccount.providerType',
  'title',
]);

/** Pass query parameters through the pipe. */
function transform(query: Record<string, unknown>): unknown {
  return pipe.transform(query, { type: 'query' });
}

describe('ListQueryPipe', () => {
  it.each([
    { title: 'a' },
    { title: null },
    { title: { contains: 'a', mode: 'insensitive' } },
    { title: { not: { in: ['a', 'b'] } } },
    { providerUpdatedAt: { gte: '2026-01-01T00:00:00.000Z', lt: '2026-02-01T00:00:00.000Z' } },
    { location: { equals: 'src/a.ts', path: ['path'] } },
    { AND: [{ title: 'a' }, { OR: [{ id: 'b' }, { repository: { name: { contains: 'c' } } }] }], NOT: { title: 'd' } },
    { assignees: { some: { actor: { username: { in: ['a'] } } } } },
    { repository: { is: { providerAccount: { providerType: { in: ['GITHUB'] } } } } },
  ])('accepts the condition %j', (where) => {
    expect(transform({ where: JSON.stringify(where) })).toEqual({ where });
  });

  it('keeps the types of condition values and texts', () => {
    const where = { AND: [{ title: { equals: '2026' } }, { title: 'true' }, { title: { in: ['null', '007'] } }] };
    expect(transform({ labels: ['1', 'true'], search: '2026', where: JSON.stringify(where) })).toEqual({
      labels: ['1', 'true'],
      search: '2026',
      where,
    });
  });

  it('expands dotted names in JSON conditions', () => {
    expect(transform({ where: '{"repository.name":{"contains":"1"},"repository.providerAccount":{}}' })).toEqual({
      where: { repository: { name: { contains: '1' }, providerAccount: {} } },
    });
  });

  it('refuses conditions with invalid JSON', () => {
    expect(() => transform({ where: '{"title":' })).toThrow(BadRequestException);
  });

  it('accepts dotted parameters, sort orders, and other options', () => {
    expect(
      transform({
        fields: 'id,title',
        orderBy: '[{"title":"asc"},{"repository":{"name":"desc"}},{"id":{"sort":"asc","nulls":"last"}}]',
        page: '2',
        'where.repository.name': 'a',
      }),
    ).toEqual({
      fields: 'id,title',
      orderBy: [{ title: 'asc' }, { repository: { name: 'desc' } }, { id: { nulls: 'last', sort: 'asc' } }],
      page: 2,
      where: { repository: { name: 'a' } },
    });
  });

  it.each([
    { body: 'a' },
    { repository: { url: 'a' } },
    { repository: { providerAccount: { displayName: 'a' } } },
    { repository: 'a' },
    { labels: { some: { id: 'a' } } },
    { some: { title: 'a' } },
    { AND: [{ title: 'a' }, { OR: [{ NOT: { body: 'a' } }] }] },
    { AND: 'a' },
    { title: { unknown: 'a' } },
    { title: { equals: { nested: 'a' } } },
    { title: { in: [{ nested: 'a' }] } },
    { title: { not: { equals: { nested: 'a' } } } },
    [{ title: 'a' }],
    'a',
  ])('refuses the condition %j', (where) => {
    expect(() => transform({ where: JSON.stringify(where) })).toThrow(BadRequestException);
  });

  it.each([
    { body: 'asc' },
    { repository: { url: 'asc' } },
    { repository: 'asc' },
    { labels: { _count: 'asc' } },
    'title',
  ])('refuses the sort order %j', (orderBy) => {
    expect(() => transform({ orderBy: JSON.stringify([orderBy]) })).toThrow(BadRequestException);
  });

  it.each(['cursor', 'distinct', 'include', 'select'])('refuses the option %s', (option) => {
    expect(() => transform({ [option]: '{"title":true}' })).toThrow(BadRequestException);
    expect(() => transform({ [`${option}.title`]: 'true' })).toThrow(BadRequestException);
  });

  it('keeps the types of condition values and texts', () => {
    const where = { AND: [{ title: { equals: '2026' } }, { title: 'true' }, { title: { in: ['null', '1'] } }] };
    expect(transform({ labels: ['1', 'true'], search: '2026', where: JSON.stringify(where) })).toEqual({
      labels: ['1', 'true'],
      search: '2026',
      where,
    });
  });

  it('expands dotted names in JSON conditions', () => {
    expect(transform({ where: '{"AND":[{"repository.name":{"contains":"1"}}]}' })).toEqual({
      where: { AND: [{ repository: { name: { contains: '1' } } }] },
    });
  });

  it('ends every sort order with the identifier', () => {
    expect(transform({ orderBy: '{"title":"asc"}' })).toEqual({ orderBy: [{ title: 'asc' }, { id: 'asc' }] });
  });

  it('translates the names of enums behind a relation at every level', () => {
    const groups = new ListQueryPipe([], { state: workItemStateField, title: scalarField });
    const where = { AND: [{}, { state: { equals: 'NEW' }, title: 'a' }, { OR: [{ state: null }] }] };
    expect(groups.transform({ where: JSON.stringify(where) }, { type: 'query' })).toEqual({
      where: {
        AND: [
          {},
          { AND: [{ title: 'a' }, { workItem: { state: { equals: 'NEW' } } }] },
          { OR: [{ AND: [{}, { workItem: { is: null } }] }] },
        ],
      },
    });
    for (const value of ['UNKNOWN', 1, { in: ['NEW'] }])
      expect(() => groups.transform({ where: JSON.stringify({ state: value }) }, { type: 'query' })).toThrow(
        BadRequestException,
      );
  });
});
