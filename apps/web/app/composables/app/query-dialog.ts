import { onMounted, type Ref, ref, watch } from 'vue';

/** Query parameter that opens a dialog of the visited page. */
const dialogParameter = 'dialog';

/** Value of the query parameter for the dialog that adds an entry. */
export const addDialogName = 'add';

/**
 * Share a dialog of a page through its address, for example `/repositories?dialog=add`.
 *
 * The parameter disappears when the dialog closes, or at once when the user cannot open the dialog.
 *
 * @param name - Value of the query parameter that opens the dialog.
 * @param options - `allowed` tells whether the current user can open the dialog; `onOpen` prepares the page for it.
 * @returns The visibility of the dialog, which the page can also change directly.
 */
export function useQueryDialog(
  name: string,
  options: { allowed?: () => boolean; onOpen?: () => void } = {},
): Ref<boolean> {
  const route = useRoute();
  const router = useRouter();
  const open = ref(false);

  /** Remove the parameter and keep the other parts of the address. */
  function removeParameter(): void {
    if (route.query[dialogParameter] !== name) return;
    const query = { ...route.query };
    delete query[dialogParameter];
    void router.replace({ hash: route.hash, query });
  }

  watch(open, (isOpen) => {
    if (!isOpen) removeParameter();
  });

  // Dialogs prepare their form when they change to open, so the address is only read after they are mounted.
  onMounted(() =>
    watch(
      () => route.query[dialogParameter],
      (value) => {
        if (value !== name) return;
        if (options.allowed && !options.allowed()) return removeParameter();
        options.onOpen?.();
        open.value = true;
      },
      { immediate: true },
    ),
  );

  return open;
}
