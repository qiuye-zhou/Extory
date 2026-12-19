<script setup lang="ts">
import { computed } from 'vue'
import { useTheme, type ThemeMode } from '../theme'

const { theme, cycleTheme } = useTheme()

const MODE_META: Record<ThemeMode, { label: string; next: string }> = {
  light: { label: '浅色', next: '深色' },
  dark: { label: '深色', next: '跟随系统' },
  auto: { label: '跟随系统', next: '浅色' },
}

const title = computed(
  () =>
    `主题：${MODE_META[theme.value].label}（点击切换为${MODE_META[theme.value].next}）`,
)
</script>

<template>
  <button
    type="button"
    aria-label="切换主题"
    class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition-colors hover:border-gray-400 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:border-gray-800 dark:text-gray-400 dark:hover:border-gray-600 dark:hover:text-gray-100 dark:focus-visible:ring-gray-100/70"
    :title="title"
    @click="cycleTheme"
  >
    <!-- 浅色 -->
    <svg
      v-if="theme === 'light'"
      viewBox="0 0 24 24"
      class="h-4 w-4"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path
        d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
      />
    </svg>
    <!-- 深色 -->
    <svg
      v-else-if="theme === 'dark'"
      viewBox="0 0 24 24"
      class="h-4 w-4"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
    <!-- 跟随系统 -->
    <svg
      v-else
      viewBox="0 0 24 24"
      class="h-4 w-4"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" />
    </svg>
  </button>
</template>
