<template>
  <UApp>
    <VitePwaManifest />
    <NuxtLayout v-if="router.currentRoute.value.meta.unavailable" name="auth">
      <LayoutUnavailable />
    </NuxtLayout>
    <NuxtLayout v-else>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>

<script setup lang="ts">
const { locale } = useI18n();
// `useRoute()` only changes after a page was rendered, which does not happen while the message is shown.
const router = useRouter();

useHead({
  htmlAttrs: {
    lang: computed(() => locale.value),
  },
});
</script>
