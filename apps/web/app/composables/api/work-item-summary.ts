import type { WorkItemSummary } from '~/types/api/resources';
import { useEzRepoApi } from './ezrepo-api';

/** Share the counters of the inbox between the sidebar and the inbox itself. */
export function useWorkItemSummary() {
  const api = useEzRepoApi();
  const summary = useState<WorkItemSummary | null>('work-item-summary', () => null);

  /** Load the current counters. An unavailable summary only hides them. */
  async function refresh(): Promise<void> {
    try {
      summary.value = (await api.workItems.summary()).data;
    } catch {
      summary.value = null;
    }
  }

  return { refresh, summary };
}
