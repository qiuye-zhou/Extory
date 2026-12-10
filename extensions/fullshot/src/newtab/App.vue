<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useGlobalStore } from './store/modules/global'
import { useTheme } from '@/composables/useTheme'
import ThemeToggle from '@/components/ThemeToggle.vue'

const globalStore = useGlobalStore()
const { initTheme, disposeTheme } = useTheme()

onMounted(initTheme)
onUnmounted(disposeTheme)
</script>

<template>
  <div
    class="min-h-screen flex flex-col items-center justify-center bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
  >
    <h1 class="text-3xl font-bold mb-2">New Tab</h1>
    <p class="text-sm text-neutral-500 dark:text-neutral-400">
      v{{ globalStore.appVersion }} · {{ globalStore.buildTime }}
    </p>

    <ThemeToggle class="mt-6" />
  </div>
</template>
