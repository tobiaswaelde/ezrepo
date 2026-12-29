import type { AxiosResponse } from 'axios';
import { describe, expect, it, vi } from 'vitest';

import { adjustTableUrl, createTableClient } from './table-client';

/** Read the parameters of a path. */
function read(url: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(url.split('?')[1]));
}

describe('adjustTableUrl', () => {
  it('keeps the default order of the API until the user sorts', () => {
    expect(read(adjustTableUrl('/issues?orderBy[0][id]=asc&page=1', [], {}))).toEqual({ page: '1' });
    expect(read(adjustTableUrl('/issues?orderBy[0][title]=asc&orderBy[1][id]=asc', [], {}))).toEqual({
      'orderBy[0][title]': 'asc',
      'orderBy[1][id]': 'asc',
    });
  });

  it('leaves out only grouping fields that the resource does not contain', () => {
    const url = `/issues?fields=${encodeURIComponent('id,repository{name,owner{id,providerType}},providerType,title')}`;

    expect(read(adjustTableUrl(url, ['providerType'], {})).fields).toBe(
      'id,repository{name,owner{id,providerType}},title',
    );
  });

  it('adds texts and lists as parameters', () => {
    const url = adjustTableUrl('/issues?page=1', [], { labels: ['bug', 'a&b'], search: 'crash', unused: undefined });

    expect(new URLSearchParams(url.split('?')[1]).getAll('labels[]')).toEqual(['bug', 'a&b']);
    expect(read(url)).toMatchObject({ page: '1', search: 'crash' });
    expect(url).not.toContain('unused');
  });
});

describe('createTableClient', () => {
  it('separates the names of related records from the groups', async () => {
    const items = [{ _count: { _all: 2 }, repositoryId: 'repository-1' }];
    const get = vi.fn().mockResolvedValue({
      data: { items, labels: { repositoryId: { 'repository-1': 'acme/shop' } } },
    } as AxiosResponse);
    const onLabels = vi.fn();
    const client = createTableClient({ client: { get }, hiddenFields: () => [], onLabels, params: () => ({}) });

    await expect(client.get('/issues/group-by?by[0]=repositoryId')).resolves.toMatchObject({ data: items });
    expect(onLabels).toHaveBeenCalledWith('repositoryId', { 'repository-1': 'acme/shop' });
  });
});
