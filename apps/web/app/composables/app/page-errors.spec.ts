import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import { createPageErrorScope } from './page-errors';

describe('createPageErrorScope', () => {
  it('names every failed part once and leaves out parts that loaded', () => {
    const scope = createPageErrorScope();
    const listFailed = ref(false);
    scope.register([
      { failed: listFailed, label: 'Issues' },
      { failed: true, label: 'Summary' },
      { failed: false, label: 'Filters' },
    ]);
    const remove = scope.register([{ failed: true, label: 'Summary' }]);

    expect(scope.labels.value).toEqual(['Summary']);
    listFailed.value = true;
    expect(scope.labels.value).toEqual(['Issues', 'Summary']);
    remove();
    expect(scope.labels.value).toEqual(['Issues', 'Summary']);
  });

  it('forgets the parts of a removed component', () => {
    const scope = createPageErrorScope();
    scope.register([{ failed: true, label: 'Issues' }])();

    expect(scope.labels.value).toEqual([]);
  });

  it('shows a specific message only for a single failure', () => {
    const scope = createPageErrorScope();
    const otherFailed = ref(false);
    scope.register([
      { failed: true, label: 'Repository', message: 'No access' },
      { failed: otherFailed, label: 'Webhook' },
    ]);

    expect(scope.message.value).toBe('No access');
    otherFailed.value = true;
    expect(scope.message.value).toBeUndefined();
  });

  it('offers no retry when no failed part can be loaded again', () => {
    const scope = createPageErrorScope();
    scope.register([
      { failed: true, label: 'Repository' },
      { failed: false, label: 'Issues', retry: vi.fn() },
    ]);

    expect(scope.canRetry.value).toBe(false);
  });

  it('retries only failed parts, runs a shared function once, and keeps parts that fail again', async () => {
    const scope = createPageErrorScope();
    const listFailed = ref(true);
    const summaryFailed = ref(true);
    const filtersFailed = ref(true);
    const finishList: Array<() => void> = [];
    const loadList = vi.fn(async () => {
      listFailed.value = false;
      await new Promise<void>((resolve) => finishList.push(resolve));
    });
    const loadSupport = vi.fn(() => {
      filtersFailed.value = false;
      throw new Error('unavailable');
    });
    const loaded = vi.fn();
    scope.register([
      { failed: listFailed, label: 'Issues', retry: loadList },
      { failed: summaryFailed, label: 'Summary', retry: loadSupport },
      { failed: filtersFailed, label: 'Filters', retry: loadSupport },
      { failed: false, label: 'Users', retry: loaded },
    ]);

    const retry = scope.retry();
    await scope.retry();
    expect(scope.retrying.value).toBe(true);
    expect(scope.labels.value).toEqual(['Issues', 'Summary', 'Filters']);
    finishList.forEach((finish) => finish());
    await retry;

    expect(loadList).toHaveBeenCalledTimes(1);
    expect(loadSupport).toHaveBeenCalledTimes(1);
    expect(loaded).not.toHaveBeenCalled();
    expect(scope.retrying.value).toBe(false);
    expect(scope.labels.value).toEqual(['Summary']);
  });
});
