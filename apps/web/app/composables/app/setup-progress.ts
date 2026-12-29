import { computed } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { SetupProgress } from '~/types/api/guides';

/** Steps of the setup in their order. */
const conditions = ['providerAccount', 'repository', 'webhookConfigured', 'webhookReceived'] as const;

/** Share the finished steps of the first setup between its guide, the help window, and the settings. */
export function useSetupProgress() {
  const api = useEzRepoApi();
  const progress = useState<SetupProgress | null>('ezrepo.guides.setup-progress', () => null);
  const failed = useState('ezrepo.guides.setup-progress-failed', () => false);

  const setupSteps = computed(() => conditions.map((key) => ({ isDone: progress.value?.[key] === true, key })));
  const finishedSteps = computed(() => setupSteps.value.filter(({ isDone }) => isDone).length);

  /** Read the progress. After a failed request, the last known progress stays. */
  async function refresh(): Promise<void> {
    try {
      progress.value = (await api.guides.setupProgress()).data;
      failed.value = false;
    } catch {
      failed.value = true;
    }
  }

  return { failed, finishedSteps, progress, refresh, setupSteps };
}
