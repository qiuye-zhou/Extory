<script setup lang="ts">
import type { PageItem } from '../types'

defineProps<{
  page: PageItem
  preview?: string
  index: number
  total: number
  /** 页面宽高比（宽 / 高），用于占位骨架 */
  aspect: number
}>()

const emit = defineEmits<{ rotate: []; remove: [] }>()
</script>

<template>
  <figure
    class="group overflow-hidden rounded-xl border border-gray-200 bg-white transition-colors duration-200 hover:border-gray-400 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-600"
  >
    <div class="relative bg-gray-50 p-2 dark:bg-gray-950">
      <img
        v-if="preview"
        :src="preview"
        :alt="`第 ${index} 页预览`"
        class="block w-full rounded-lg border border-gray-200 bg-white dark:border-gray-800"
        draggable="false"
      />
      <div
        v-else
        class="animate-pulse rounded-lg bg-gray-200 dark:bg-gray-800"
        :style="{ aspectRatio: String(aspect) }"
      />

      <span
        v-if="page.rotate"
        class="absolute top-3 left-3 rounded-md bg-gray-900 px-2 py-0.5 text-[10px] font-medium text-white tabular-nums dark:bg-gray-100 dark:text-gray-900"
      >
        旋转 {{ page.rotate }}°
      </span>
    </div>

    <figcaption
      class="flex items-center justify-between border-t border-gray-100 px-3 py-2 dark:border-gray-800"
    >
      <span class="text-xs text-gray-500 tabular-nums dark:text-gray-400">
        第 {{ index }} / {{ total }} 页
      </span>
      <div class="flex items-center gap-1">
        <button
          type="button"
          title="旋转 90°"
          aria-label="旋转此页 90 度"
          class="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:text-gray-500 dark:hover:bg-gray-800 dark:hover:text-gray-100 dark:focus-visible:ring-gray-100/70"
          @click="emit('rotate')"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M21 12a9 9 0 1 1-3.4-7" />
            <path d="M21 3v6h-6" />
          </svg>
        </button>
        <button
          type="button"
          title="删除此页"
          aria-label="删除此页"
          class="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-red-400/70 focus-visible:outline-none dark:text-gray-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
          @click="emit('remove')"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
    </figcaption>
  </figure>
</template>
