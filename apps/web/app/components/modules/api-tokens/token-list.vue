<template>
  <ul class="divide-y divide-default">
    <li v-for="token in tokens" :key="token.id" class="flex flex-wrap items-center justify-between gap-4 py-3">
      <div class="min-w-0 flex-1 basis-60">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-medium wrap-anywhere">{{ token.name }}</span>
          <UBadge variant="subtle" :color="statusColors[apiTokenStatus(token)]">
            {{ $t(`apiTokens.status.${apiTokenStatus(token)}`) }}
          </UBadge>
        </div>
        <p class="mt-1 text-sm">
          {{ token.permissions.map((permission) => $t(`apiTokens.permission.${permission}`)).join(' · ') }}
        </p>
        <p class="mt-1 text-xs text-muted wrap-anywhere">
          {{ describeScope(token) }} ·
          <span class="font-mono">{{ token.tokenPrefix }}…</span>
        </p>
        <p class="mt-1 text-xs text-muted">
          {{ $t('apiTokens.createdAt', { date: formatDateTime(token.createdAt) }) }} ·
          {{
            token.lastUsedAt
              ? $t('apiTokens.lastUsedAt', { date: formatDateTime(token.lastUsedAt) })
              : $t('apiTokens.neverUsed')
          }}
          ·
          {{
            token.expiresAt
              ? $t('apiTokens.expiresAt', { date: formatDateTime(token.expiresAt) })
              : $t('apiTokens.neverExpires')
          }}
        </p>
      </div>
      <UButton
        v-if="!token.revokedAt"
        color="error"
        icon="i-lucide-ban"
        size="sm"
        variant="soft"
        :label="$t('apiTokens.revoke')"
        :loading="revokingId === token.id"
        @click="emit('revoke', token)"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useDateTime } from '~/composables/use-date-time';
import type { ApiToken } from '~/types/api/resources';
import { apiTokenStatus } from '~/util/api-token';

const props = defineProps<{ revokingId?: string; showOwner?: boolean; tokens: ApiToken[] }>();
const emit = defineEmits<{ revoke: [token: ApiToken] }>();
const { t } = useI18n();
const { formatDateTime } = useDateTime();
const statusColors = { ACTIVE: 'success', EXPIRED: 'neutral', REVOKED: 'error' } as const;

/** Name the owner, the runner, and the repositories of a token as far as they apply. */
function describeScope(token: ApiToken): string {
  return [
    ...(props.showOwner ? [t('apiTokens.owner', { name: token.username })] : []),
    ...(token.runnerName ? [t('apiTokens.runner', { name: token.runnerName })] : []),
    token.allRepositories ? t('apiTokens.allRepositories') : t('apiTokens.repositoryCount', token.repositoryIds.length),
  ].join(' · ');
}
</script>
