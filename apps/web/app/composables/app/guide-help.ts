import { computed, ref } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useGuides, useSetupGuide } from '~/composables/app/guides';
import type { GuideDefinition } from '~/guides/types';
import { isDialogOpen, waitForDialog, waitForPage } from '~/util/guide-targets';
import { getGuidePath, matchesGuide, needsEntry } from '~/util/guides';

/** Entry that a guide explains: its identifier, nothing without one, or an unknown one while it loads. */
type GuideEntry = string | null | undefined;

/** Share the visibility of the help window between the menu, the search, and the settings. */
export function useHelpWindow() {
  return { open: useState<boolean>('ezrepo.help.open', () => false) };
}

/** Provide the guides of the help window and play them on their page. */
export function useGuideHelp() {
  const api = useEzRepoApi();
  const router = useRouter();
  const { accessibleGuides, active, end, start } = useGuides();
  const { startSetup } = useSetupGuide();
  const { open } = useHelpWindow();
  const entries = ref<Record<string, GuideEntry>>({});
  const failed = ref(false);

  /** Requests for the first entry that a user can open. */
  const entryRequests: Record<string, () => Promise<string | null>> = {
    'repository-details': async () => (await api.repositories.list(1)).data.items[0]?.id ?? null,
    'update-request': async () => (await api.updateRequests.listRecent()).data.items[0]?.id ?? null,
  };

  const guides = computed(() =>
    accessibleGuides.value.map((guide) => {
      const isReady = guide.isWorkflow || !needsEntry(guide) || matchesGuide(guide, router.currentRoute.value.path);
      const entry = entries.value[guide.key];
      return {
        guide,
        isLoading: !isReady && entry === undefined && !failed.value,
        isUnavailable: !isReady && !entry && (entry === null || failed.value),
      };
    }),
  );

  /** Look for the entries that some guides need. */
  async function loadEntries(): Promise<void> {
    entries.value = {};
    failed.value = false;
    await Promise.all(
      accessibleGuides.value.filter(needsEntry).map(async ({ key }) => {
        try {
          const entry = (await entryRequests[key]?.()) ?? null;
          entries.value = { ...entries.value, [key]: entry };
        } catch {
          failed.value = true;
        }
      }),
    );
  }

  /** Close the help window, open the page of a guide, and play it as soon as the page has its data. */
  async function play(guide: GuideDefinition): Promise<void> {
    const isCurrent = () => matchesGuide(guide, router.currentRoute.value.path);
    open.value = false;
    if (guide.isWorkflow) {
      await waitForDialog();
      return startSetup();
    }
    if (!isCurrent()) await navigateTo(getGuidePath(guide, entries.value[guide.key] ?? undefined));
    // The user can stay on a page with unsaved changes.
    if (!isCurrent()) return;
    await waitForDialog();
    await waitForPage(() => isCurrent() && !open.value);
    if (isCurrent() && !isDialogOpen()) start(guide);
  }

  /** Open the help window. A guide that plays ends, because its bubble would cover the window. */
  function show(): void {
    if (active.value) end(active.value.step === active.value.definition.steps.length - 1 ? 'COMPLETED' : 'SKIPPED');
    open.value = true;
  }

  return { failed, guides, loadEntries, open, play, show };
}
