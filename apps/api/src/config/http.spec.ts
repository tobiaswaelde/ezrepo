import { getCorsOrigins, parseQueryString, validationOptions } from './http.js';

describe('HTTP configuration', () => {
  it('parses and trims explicit CORS origins', () => {
    expect(getCorsOrigins('https://one.example, https://two.example')).toEqual([
      'https://one.example',
      'https://two.example',
    ]);
  });

  it('allows all origins only when explicitly configured', () => {
    expect(getCorsOrigins('*')).toBe(true);
    expect(validationOptions.whitelist).toBe(true);
    expect(validationOptions.forbidNonWhitelisted).toBe(true);
  });

  it('parses nested and repeated query parameters without losing values', () => {
    expect(parseQueryString('by[0]=owner&orderBy[_count][_all]=desc&where={"a.b":1}&page=2')).toEqual({
      by: ['owner'],
      orderBy: { _count: { _all: 'desc' } },
      page: '2',
      where: '{"a.b":1}',
    });
    const labels = Array.from({ length: 100 }, (_, index) => `label ${index}`);
    expect(parseQueryString(labels.map((label) => `labels=${encodeURIComponent(label)}`).join('&'))).toEqual({
      labels,
    });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    parseQueryString('__proto__[polluted]=true');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
