import type { ValidationPipeOptions } from '@nestjs/common';
import { parse } from 'qs';

/** Nest validation settings used for every request DTO. */
export const validationOptions: ValidationPipeOptions = {
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: false },
  validationError: { target: false, value: false },
  whitelist: true,
};

/**
 * Convert the CORS environment value into Nest's allowed-origin setting.
 *
 * @param corsOrigin - A comma-separated list of origins, or `*`.
 * @returns Explicit allowed origins or true for an intentional wildcard.
 */
export function getCorsOrigins(corsOrigin: string): true | string[] {
  if (corsOrigin.trim() === '*') {
    return true;
  }

  return corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/** Largest accepted JSON body; package inventories of large repositories exceed Express's default of 100 kB. */
export const jsonBodyLimit = '1mb';

/**
 * Parse the query of a request, including nested parameters such as `orderBy[name]=asc`.
 *
 * The limits keep long lists of repeated parameters intact and stop a request from creating deep objects.
 *
 * @param query - Query text of the URL without the question mark.
 * @returns Parameters by name.
 */
export function parseQueryString(query: string): Record<string, unknown> {
  return parse(query, { arrayLimit: 1_000, depth: 5, parameterLimit: 1_000 });
}
