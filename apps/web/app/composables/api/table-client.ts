import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';

/** Response of a grouping request. */
interface GroupResponse {
  items: Record<string, unknown>[];
  labels?: Record<string, Record<string, string>>;
}

/** Adjustments between Query Kit and the ezRepo API. */
export interface TableClientOptions {
  client: Pick<AxiosInstance, 'get'>;
  /** Grouping fields that the resource does not contain. */
  hiddenFields: () => readonly string[];
  /** Receives the names of related records in a grouping response. */
  onLabels: (field: string, labels: Record<string, string>) => void;
  /** Additional parameters of every request. */
  params: () => Record<string, readonly string[] | string | undefined>;
}

/**
 * Adjust the parameters of a table request.
 *
 * @param url - Requested path with the parameters of Query Kit.
 * @param hiddenFields - Grouping fields that must not be requested as fields of the resource.
 * @param params - Additional parameters.
 * @returns The path with adjusted parameters.
 */
export function adjustTableUrl(
  url: string,
  hiddenFields: readonly string[],
  params: Record<string, readonly string[] | string | undefined>,
): string {
  const [path = '', text = ''] = url.split('?');
  const query = new URLSearchParams(text);
  const orders = [...query.keys()].filter((key) => key.startsWith('orderBy['));
  // Without a selected sort order, the API uses the default order of the list.
  if (orders.length === 1 && orders[0] === 'orderBy[0][id]') query.delete(orders[0]);
  const fields = query.get('fields');
  if (fields) {
    const hidden = new Set(hiddenFields);
    query.set(
      'fields',
      splitFields(fields)
        .filter((field) => !hidden.has(field))
        .join(','),
    );
  }
  for (const [name, value] of Object.entries(params)) {
    if (typeof value === 'string' && value) query.set(name, value);
    else if (Array.isArray(value)) value.forEach((entry: string) => query.append(`${name}[]`, entry));
  }
  return `${path}?${query}`;
}

/**
 * Split a field selection such as `id,repository{name,owner}` at its top level.
 *
 * @param fields - Field selection of Query Kit.
 * @returns One entry per field of the resource.
 */
function splitFields(fields: string): string[] {
  return fields.match(/[^,{]+(?:\{(?:[^{}]|\{[^{}]*\})*\})?/g) ?? [];
}

/**
 * Create the client that Query Kit uses to load rows and groups.
 *
 * @param options - API client and adjustments.
 * @returns A client that only reads.
 */
export function createTableClient(options: TableClientOptions): AxiosInstance {
  async function get(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse> {
    const response = await options.client.get<unknown>(
      adjustTableUrl(url, options.hiddenFields(), options.params()),
      config,
    );
    if (!url.split('?')[0]?.endsWith('/group-by')) return response;
    const { items, labels = {} } = response.data as GroupResponse;
    for (const [field, names] of Object.entries(labels)) options.onLabels(field, names);
    return { ...response, data: items };
  }
  return { get } as unknown as AxiosInstance;
}
