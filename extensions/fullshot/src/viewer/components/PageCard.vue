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
    class="group overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-md dark:border-neutral-800 dark:bg-neutral-800 dark:hover:border-neutral-700"
  >
    <div class="relative bg-neutral-50 p-2 dark:bg-neutral-900">
      <img
        v-if="preview"
        :src="preview"
        :alt="`第 ${index} 页预览`"
        class="block w-full rounded-lg bg-white shadow-sm ring-1 ring-neutral-900/5 dark:ring-white/5"
        draggable="false"
      />
      <div
        v-else
        class="animate-pulse rounded-lg bg-neutral-200 dark:bg-neutral-700"
        :style="{ aspectRatio: String(aspect) }"
      />

      <span
        v-if="page.rotate"
        class="absolute top-3 left-3 rounded-full bg-neutral-900/75 px-2 py-0.5 text-[10px] font-medium text-white tabular-nums backdrop-blur-sm"
      >
        旋转 {{ page.rotate }}°
      </span>
    </div>

    <figcaption
      class="flex items-center justify-between border-t border-neutral-100 px-3 py-2 dark:border-neutral-700/70"
    >
      <span class="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
        第 {{ index }} / {{ total }} 页
      </span>
      <div class="flex items-center gap-1">
        <button
          type="button"
          title="旋转 90°"
          aria-label="旋转此页 90 度"
          class="flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/70 dark:text-neutral-500 dark:hover:bg-neutral-700 dark:hover:text-neutral-300 dark:focus-visible:ring-neutral-100/70"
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
          class="flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/70 dark:text-neutral-500 dark:hover:bg-neutral-700 dark:hover:text-neutral-100 dark:focus-visible:ring-neutral-100/70"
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
