import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';

import { isDatabaseOutdated, setDatabaseOutdated } from '../app/database-schema';
import { createApiClient } from './api';

describe('createApiClient', () => {
  afterEach(() => setDatabaseOutdated(false));

  it('uses the configured API base URL', () => {
    const client = createApiClient('https://ezrepo.example.test/api/v1', 'access-token');

    expect(client.defaults.baseURL).toBe('https://ezrepo.example.test/api/v1');
  });

  it.each([
    ['DATABASE_SCHEMA_OUTDATED', true],
    [undefined, false],
  ])('recognizes a refused request with the code %s as an outdated database: %s', async (code, expected) => {
    const client = createApiClient('https://ezrepo.example.test/api/v1');
    const failure = (config: InternalAxiosRequestConfig) =>
      new AxiosError('Unavailable', undefined, config, undefined, { data: { code }, status: 503 } as AxiosResponse);

    await expect(client.get('/issues', { adapter: (config) => Promise.reject(failure(config)) })).rejects.toMatchObject(
      { message: 'Unavailable' },
    );

    expect(isDatabaseOutdated.value).toBe(expected);
  });
});
