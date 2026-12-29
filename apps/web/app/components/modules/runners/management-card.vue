<template>
  <UCard data-guide="runners" :ui="{ body: 'space-y-4' }">
    <template #header>
      <div class="flex flex-col items-start justify-between gap-4 sm:flex-row">
        <div>
          <h2 class="font-semibold">{{ $t('runners.title') }}</h2>
          <p class="text-sm text-muted">{{ $t('runners.description') }}</p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <CommonDocsLink area="runners" />
          <UButton
            data-guide="runner-create"
            icon="i-lucide-plus"
            :label="$t('runners.create')"
            @click="openDialog()"
          />
        </div>
      </div>
    </template>

    <UAlert
      v-if="revokeError"
      color="error"
      icon="i-lucide-circle-alert"
      variant="subtle"
      :title="$t('runners.revokeError')"
    />
    <p v-if="loadError" class="text-sm text-muted">{{ $t('pageErrors.unavailable') }}</p>
    <div v-else-if="loading && runners.length === 0" class="space-y-3">
      <USkeleton v-for="index in 2" :key="index" class="h-16 w-full" />
    </div>
    <p v-else-if="runners.length === 0" class="text-sm text-muted">{{ $t('runners.empty') }}</p>
    <ul v-else class="divide-y divide-default" :aria-label="$t('runners.title')">
      <li v-for="runner in runners" :key="runner.id" class="flex flex-wrap items-center justify-between gap-4 py-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-medium">{{ runner.name }}</span>
            <UBadge variant="subtle" :color="runner.revokedAt ? 'error' : 'success'">
              {{ $t(runner.revokedAt ? 'runners.revoked' : 'runners.active') }}
            </UBadge>
          </div>
          <p v-if="runner.tokenPrefix" class="mt-1 font-mono text-xs text-muted">{{ runner.tokenPrefix }}…</p>
          <p class="mt-1 text-xs text-muted">
            {{ $t('runners.createdAt', { date: formatDateTime(runner.createdAt) }) }} ·
            {{
              runner.lastSeenAt
                ? $t('runners.lastSeen', { date: formatDateTime(runner.lastSeenAt) })
                : $t('runners.neverSeen')
            }}
          </p>
          <p v-if="!runner.revokedAt" class="mt-1 text-sm wrap-anywhere">
            {{ repositoryNames(runner) || $t('runners.noRepositories') }}
          </p>
        </div>
        <div v-if="!runner.revokedAt" class="flex flex-wrap gap-2">
          <UButton
            color="neutral"
            icon="i-lucide-key-round"
            size="sm"
            variant="soft"
            :label="$t('runners.createToken')"
            @click="openTokenDialog(runner)"
          />
          <UButton
            color="neutral"
            icon="i-lucide-pencil"
            size="sm"
            variant="soft"
            :label="$t('runners.edit')"
            @click="openDialog(runner)"
          />
          <UButton
            color="error"
            icon="i-lucide-ban"
            size="sm"
            variant="soft"
            :label="$t('runners.revoke')"
            :loading="revokingId === runner.id"
            @click="revoke(runner)"
          />
        </div>
      </li>
    </ul>
  </UCard>

  <ModulesRunnersRunnerDialog
    v-model:open="dialogOpen"
    :runner="selectedRunner"
    @created="openTokenDialog"
    @saved="load"
  />
  <ModulesApiTokensCreateDialog v-model:open="tokenDialogOpen" :runner="tokenRunner" />
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import { useDateTime } from '~/composables/use-date-time';
import type { Runner } from '~/types/api/resources';

const { t } = useI18n();
const api = useEzRepoApi();
const { formatDateTime } = useDateTime();
const runners = ref<Runner[]>([]);
const loading = ref(false);
const loadError = ref(false);
const revokeError = ref(false);
const revokingId = ref<string>();
const dialogOpen = ref(false);
const selectedRunner = ref<Runner>();
const tokenDialogOpen = ref(false);
const tokenRunner = ref<Runner>();

function openDialog(runner?: Runner): void {
  selectedRunner.value = runner;
  dialogOpen.value = true;
}

/** Offer a token for a runner, which has no credential without one. */
function openTokenDialog(runner: Runner): void {
  tokenRunner.value = runner;
  tokenDialogOpen.value = true;
}

function repositoryNames(runner: Runner): string {
  return runner.repositories.map(({ name, owner }) => `${owner}/${name}`).join(', ');
}

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = false;
  try {
    runners.value = (await api.runners.list()).data;
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

async function revoke(runner: Runner): Promise<void> {
  if (!window.confirm(t('runners.revokeConfirm', { name: runner.name }))) return;
  revokingId.value = runner.id;
  revokeError.value = false;
  try {
    await api.runners.revoke(runner.id);
    await load();
  } catch {
    revokeError.value = true;
  } finally {
    revokingId.value = undefined;
  }
}

usePageErrors([{ failed: loadError, label: () => t('runners.title'), retry: load }]);
onMounted(() => void load());
</script>
