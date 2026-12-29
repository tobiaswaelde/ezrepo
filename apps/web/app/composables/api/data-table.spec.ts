import { describe, expect, it } from 'vitest';

import { groupName } from './data-table';

const texts = { empty: 'Without value', no: 'No', yes: 'Yes' };

describe('groupName', () => {
  it('names groups without a value by their field', () => {
    const field = { empty: 'Without author', label: 'Author', value: 'authorId' };

    expect(groupName({ value: null }, field, undefined, texts)).toBe('Without author');
    expect(groupName({ value: null }, undefined, undefined, texts)).toBe('Without value');
  });

  it('prefers localized values over names from the API and raw values', () => {
    const field = { format: (value: unknown) => `State ${String(value)}`, label: 'State', value: 'state' };

    expect(groupName({ value: 'OPEN' }, field, 'Name', texts)).toBe('State OPEN');
    expect(groupName({ value: 'user-1' }, undefined, 'Vera', texts)).toBe('Vera');
    expect(groupName({ value: 'main' }, undefined, undefined, texts)).toBe('main');
    expect(groupName({ value: '' }, undefined, undefined, texts)).toBe('Without value');
    expect(groupName({ value: false }, undefined, undefined, texts)).toBe('No');
  });
});
