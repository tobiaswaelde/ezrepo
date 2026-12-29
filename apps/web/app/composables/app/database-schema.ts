import { isAxiosError } from 'axios';
import { readonly, ref } from 'vue';

const schemaOutdatedCode = 'DATABASE_SCHEMA_OUTDATED';

const outdated = ref(false);

/** Whether the API refuses its data because database migrations are missing. */
export const isDatabaseOutdated = readonly(outdated);

/**
 * Recognize the response of an API whose database misses migrations.
 *
 * @param error - Failure of an API request.
 */
export function reportDatabaseError(error: unknown): void {
  if (isAxiosError<{ code?: string }>(error) && error.response?.data?.code === schemaOutdatedCode) {
    outdated.value = true;
  }
}

/** Apply the state that the health endpoint reports. */
export function setDatabaseOutdated(value: boolean): void {
  outdated.value = value;
}
