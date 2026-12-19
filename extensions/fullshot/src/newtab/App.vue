<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useGlobalStore } from './store/modules/global'
import { useTheme } from '@extory/shared/theme'
import ThemeToggle from '@extory/shared/ui/ThemeToggle.vue'

const globalStore = useGlobalStore()
const { initTheme, disposeTheme } = useTheme()

onMounted(initTheme)
onUnmounted(disposeTheme)
</script>

<template>
  <div
    class="min-h-screen flex flex-col items-center justify-center bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100"
  >
    <h1 class="text-3xl font-bold mb-2">New Tab</h1>
    <p class="text-sm text-gray-500 dark:text-gray-400">
      v{{ globalStore.appVersion }} · {{ globalStore.buildTime }}
    </p>

    <ThemeToggle class="mt-6" />
  </div>
</template>
