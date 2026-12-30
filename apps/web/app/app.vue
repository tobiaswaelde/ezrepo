<script setup lang="ts">
const { locale } = useI18n();

useHead({
  htmlAttrs: {
    lang: computed(() => locale.value),
  },
});
</script>

<template>
  <UApp>
    <VitePwaManifest />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
