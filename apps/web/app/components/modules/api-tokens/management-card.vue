<template>
  <UCard data-guide="api-tokens" :ui="{ body: 'space-y-4' }">
    <template #header>
      <div class="flex flex-col items-start justify-between gap-4 sm:flex-row">
        <div>
          <h2 class="font-semibold">{{ $t('apiTokens.title') }}</h2>
          <p class="text-sm text-muted">{{ $t('apiTokens.description') }}</p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <CommonDocsLink area="apiTokens" />
          <UButton
            data-guide="api-token-create"
            icon="i-lucide-plus"
            :label="$t('apiTokens.create')"
            @click="dialogOpen = true"
          />
        </div>
      </div>
    </template>

    <UAlert
      v-if="revokeError"
      color="error"
      icon="i-lucide-circle-alert"
      variant="subtle"
      :title="$t('apiTokens.revokeError')"
    />
    <p v-if="loadError" class="text-sm text-muted">{{ $t('pageErrors.unavailable') }}</p>
    <div v-else-if="loading && tokens.length === 0" class="space-y-3">
      <USkeleton v-for="index in 2" :key="index" class="h-16 w-full" />
    </div>
    <template v-else>
      <p v-if="ownTokens.length === 0" class="text-sm text-muted">{{ $t('apiTokens.empty') }}</p>
      <ModulesApiTokensTokenList
        v-else
        :aria-label="$t('apiTokens.title')"
        :revoking-id="revokingId"
        :tokens="ownTokens"
        @revoke="revoke"
      />
      <section v-if="otherTokens.length > 0" class="border-t border-default pt-4" aria-labelledby="other-api-tokens">
        <h3 id="other-api-tokens" class="text-sm font-semibold">{{ $t('apiTokens.othersTitle') }}</h3>
        <ModulesApiTokensTokenList
          show-owner
          :aria-label="$t('apiTokens.othersTitle')"
          :revoking-id="revokingId"
          :tokens="otherTokens"
          @revoke="revoke"
        />
      </section>
    </template>
  </UCard>

  <ModulesApiTokensCreateDialog v-model:open="dialogOpen" @created="load" />
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import { useAuthStore } from '~/store/auth';
import type { ApiToken } from '~/types/api/resources';

const { t } = useI18n();
const api = useEzRepoApi();
const auth = useAuthStore();
const tokens = ref<ApiToken[]>([]);
const loading = ref(false);
const loadError = ref(false);
const revokeError = ref(false);
const revokingId = ref<string>();
const dialogOpen = ref(false);
const ownTokens = computed(() => tokens.value.filter(({ userId }) => userId === auth.user?.id));
const otherTokens = computed(() => tokens.value.filter(({ userId }) => userId !== auth.user?.id));

/** Load own tokens and, for administrators, the tokens of all users. */
async function load(): Promise<void> {
  loading.value = true;
  loadError.value = false;
  try {
    tokens.value = (await api.apiTokens.list()).data;
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

/** Revoke a token after a confirmation. */
async function revoke(token: ApiToken): Promise<void> {
  if (!window.confirm(t('apiTokens.revokeConfirm', { name: token.name }))) return;
  revokingId.value = token.id;
  revokeError.value = false;
  try {
    await api.apiTokens.revoke(token.id);
    await load();
  } catch {
    revokeError.value = true;
  } finally {
    revokingId.value = undefined;
  }
}

usePageErrors([{ failed: loadError, label: () => t('apiTokens.title'), retry: load }]);
onMounted(() => void load());
</script>
