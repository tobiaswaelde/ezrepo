import { describe, expect, it } from 'vitest';

import type { UpdateRequestItem } from '~/types/api/resources';
import { updateRequestTitle } from './update-request-title';

const item = { fromVersion: '1.0.0', packageName: 'vite', toVersion: '1.0.1' } as UpdateRequestItem;
const bundleName = (count: number) => `${count} updates`;

describe('updateRequestTitle', () => {
  it('names a single update by its versions and a bundle by its size', () => {
    expect(updateRequestTitle({ items: [item] }, bundleName)).toBe('vite 1.0.0 → 1.0.1');
    expect(updateRequestTitle({ items: [item, item] }, bundleName)).toBe('2 updates');
  });
});
