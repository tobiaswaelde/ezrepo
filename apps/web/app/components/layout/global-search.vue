<template>
  <UButton
    aria-keyshortcuts="Control+K Meta+K /"
    class="sm:w-72 sm:justify-start"
    color="neutral"
    data-guide="search"
    icon="i-lucide-search"
    variant="outline"
    :aria-label="$t('layout.search')"
    @click="showSearch"
  >
    <span class="hidden font-normal text-muted sm:inline">{{ $t('layout.search') }}</span>
    <template #trailing>
      <span class="ms-auto hidden items-center gap-0.5 sm:flex">
        <UKbd value="meta" />
        <UKbd>K</UKbd>
      </span>
    </template>
  </UButton>
</template>

<script setup lang="ts">
import { useCommandPalette } from '~/composables/app/command-palette';

const { show: showSearch } = useCommandPalette();
</script>
