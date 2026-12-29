import { isAxiosError } from 'axios';
import type { MaybeRefOrGetter } from 'vue';
import { computed, ref, toValue, watch } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { AvailableWorkItemDecision, WorkItemDetail } from '~/types/api/resources';

const oppositeDecisions: Partial<Record<AvailableWorkItemDecision, AvailableWorkItemDecision>> = {
  APPROVE: 'WITHDRAW',
  REJECT: 'RECONSIDER',
  RETRY: 'WITHDRAW',
};

const isConflict = (error: unknown): boolean => isAxiosError(error) && error.response?.status === 409;

/**
 * Load the selected inbox entry and decide on it.
 *
 * `onChanged` updates the list. It receives the ID after a decision, so that the page can select the next entry.
 */
export function useInboxDetails(
  selectedId: MaybeRefOrGetter<string | null>,
  onChanged: (decidedId?: string) => Promise<void>,
) {
  const { t } = useI18n();
  const toast = useToast();
  const api = useEzRepoApi();
  const item = ref<WorkItemDetail | null>(null);
  const loading = ref(false);
  const loadError = ref(false);
  /** The last decision was refused because the displayed content was outdated. */
  const outdated = ref(false);
  const pending = ref<{ id: string; kind: AvailableWorkItemDecision } | null>(null);
  const deciding = computed(() => (pending.value?.id === item.value?.id ? (pending.value?.kind ?? null) : null));
  let latestRequest = 0;

  /** Load the entry again. An older response never replaces a newer one. */
  async function load(): Promise<void> {
    const id = toValue(selectedId);
    const request = ++latestRequest;
    loadError.value = false;
    if (!id) {
      item.value = null;
      loading.value = false;
      return;
    }
    loading.value = true;
    try {
      const { data } = await api.workItems.get(id);
      if (request === latestRequest) item.value = data;
    } catch {
      if (request === latestRequest) {
        item.value = null;
        loadError.value = true;
      }
    } finally {
      if (request === latestRequest) loading.value = false;
    }
  }

  /** Take back a decision with the content that it applied to. */
  async function undo(decided: WorkItemDetail, kind: AvailableWorkItemDecision): Promise<void> {
    try {
      await api.workItems.decide(decided.id, kind, decided.fingerprint);
    } catch (error) {
      toast.add({ color: 'error', title: t(isConflict(error) ? 'inbox.undoError' : 'inbox.decisionError') });
    }
    await onChanged();
    if (toValue(selectedId) === decided.id) await load();
  }

  function announce(decided: WorkItemDetail, kind: AvailableWorkItemDecision): void {
    const opposite = oppositeDecisions[kind];
    const id = `inbox-decision-${decided.id}`;
    toast.add({
      actions:
        opposite && decided.decisions.includes(opposite)
          ? [
              {
                color: 'neutral',
                label: t('inbox.undo'),
                loadingAuto: true,
                onClick: async (event) => {
                  event?.stopPropagation();
                  await undo(decided, opposite);
                  toast.remove(id);
                },
                variant: 'outline',
              },
            ]
          : undefined,
      color: 'success',
      description: `#${decided.number} ${decided.title}`,
      id,
      title: t(`inbox.decisions.${kind}`),
    });
  }

  /** Decide on the displayed content. */
  async function decide(kind: AvailableWorkItemDecision): Promise<void> {
    const current = item.value;
    if (!current || pending.value) return;
    pending.value = { id: current.id, kind };
    outdated.value = false;
    try {
      const { data } = await api.workItems.decide(current.id, kind, current.fingerprint);
      announce(data, kind);
      await onChanged(current.id);
      if (item.value?.id === current.id) item.value = data;
    } catch (error) {
      if (!isConflict(error)) {
        toast.add({ color: 'error', title: t('inbox.decisionError') });
        return;
      }
      await Promise.all([load(), onChanged()]);
      if (item.value?.id === current.id) outdated.value = true;
    } finally {
      pending.value = null;
    }
  }

  watch(
    () => toValue(selectedId),
    () => {
      outdated.value = false;
      item.value = null;
      void load();
    },
    { immediate: true },
  );

  return { decide, deciding, item, load, loadError, loading, outdated };
}
