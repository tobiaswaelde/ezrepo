import {
  computed,
  inject,
  onScopeDispose,
  provide,
  ref,
  shallowReactive,
  toValue,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';

/** One independently loaded part of a page that can fail. */
export interface PageErrorSource {
  /** Whether the latest attempt to load this part failed. */
  failed: MaybeRefOrGetter<boolean>;
  /** Short localized name of the part. */
  label: MaybeRefOrGetter<string>;
  /** Localized text that explains the failure better than the name of the part, for example missing access. */
  message?: MaybeRefOrGetter<string | undefined>;
  /** Load the part again. Parts loaded by the same function are retried once. */
  retry?: () => unknown;
}

/** Failed parts of one page or dialog, combined into a single message. */
export interface PageErrorScope {
  canRetry: ComputedRef<boolean>;
  labels: ComputedRef<string[]>;
  message: ComputedRef<string | undefined>;
  register: (sources: readonly PageErrorSource[]) => () => void;
  retry: () => Promise<void>;
  retrying: Ref<boolean>;
}

/**
 * Create an empty list of page parts.
 *
 * @returns The failed parts with one shared retry.
 */
export function createPageErrorScope(): PageErrorScope {
  const registrations = shallowReactive(new Map<symbol, readonly PageErrorSource[]>());
  const retrying = ref(false);
  const retriedSources = ref<ReadonlySet<PageErrorSource>>(new Set());
  // Parts that are loading again stay listed, so that the message does not disappear and return.
  const failures = computed(() =>
    [...registrations.values()].flat().filter((source) => toValue(source.failed) || retriedSources.value.has(source)),
  );
  const labels = computed(() => [...new Set(failures.value.map((source) => toValue(source.label)))]);
  const message = computed(() => {
    const [failure, ...others] = failures.value;
    return failure && others.length === 0 ? toValue(failure.message) : undefined;
  });
  const canRetry = computed(() => failures.value.some((source) => source.retry));

  function register(sources: readonly PageErrorSource[]): () => void {
    const key = Symbol('page-errors');
    registrations.set(key, sources);
    return () => registrations.delete(key);
  }

  async function retry(): Promise<void> {
    if (retrying.value) return;
    retrying.value = true;
    retriedSources.value = new Set(failures.value);
    const actions = new Set(failures.value.flatMap((source) => source.retry ?? []));
    await Promise.allSettled([...actions].map(async (action) => action()));
    retriedSources.value = new Set();
    retrying.value = false;
  }

  return { canRetry, labels, message, register, retry, retrying };
}

const pageScope = createPageErrorScope();
const pageErrorScopeKey: InjectionKey<PageErrorScope> = Symbol('page-error-scope');

/** Access the messages of the surrounding dialog, or of the page outside of dialogs. */
export function usePageErrorScope(): PageErrorScope {
  return inject(pageErrorScopeKey, pageScope);
}

/** Collect the failures of a dialog separately, because its page is covered. */
export function providePageErrorScope(): PageErrorScope {
  const scope = createPageErrorScope();
  provide(pageErrorScopeKey, scope);
  return scope;
}

/**
 * Report the parts that a component loads to the message of its page or dialog.
 *
 * @param sources - Parts with their failure state, name, and retry.
 * @param scope - Messages to report to. Only needed by the component that provides the scope.
 */
export function usePageErrors(sources: readonly PageErrorSource[], scope = usePageErrorScope()): void {
  onScopeDispose(scope.register(sources));
}
