import { computed, type ComputedRef } from 'vue';

import type { DataTableGroupField } from '~/composables/api/data-table';
import { useProviderType } from '~/composables/enums/provider-type';
import type { ProviderType } from '~/types/api/resources';

/** Present the grouping fields that several tables share. */
export function useTableGroups(): {
  /** Fields for the repository and the provider behind it. */
  commonFields: ComputedRef<DataTableGroupField[]>;
  /** Create a field whose values have localized texts below a common key. */
  enumField: (value: string, label: string, texts: string, empty?: string) => DataTableGroupField;
} {
  const { t } = useI18n();
  const { getLabel } = useProviderType();
  const enumField = (value: string, label: string, texts: string, empty?: string): DataTableGroupField => ({
    empty,
    format: (entry) => t(`${texts}.${String(entry)}`),
    label,
    value,
  });
  const commonFields = computed<DataTableGroupField[]>(() => [
    { empty: t('tableGroups.without.repository'), label: t('workItems.repository'), value: 'repositoryId' },
    { format: (value) => getLabel(value as ProviderType), label: t('workItems.provider'), value: 'providerType' },
  ]);

  return { commonFields, enumField };
}
