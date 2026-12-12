<script setup lang="ts">
import { useGlobalStore } from '../store/modules/global'
import { storeToRefs } from 'pinia'
import TimeClock from './TimeClock.vue'

const global = useGlobalStore()
const { appVersion } = storeToRefs(global)
</script>
<template>
  <div class="border-b border-gray-200 p-4 dark:border-gray-800">
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <div class="mb-1 flex items-center gap-2">
          <h1
            class="truncate text-lg font-bold text-gray-700 dark:text-gray-200"
          >
            新标签页
          </h1>
          <span
            class="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500 tabular-nums dark:bg-gray-700 dark:text-gray-300"
          >
            v{{ appVersion }}
          </span>
        </div>
        <p class="text-[11px] text-gray-400 dark:text-gray-500">
          简洁的新标签页 · 搜索 / 待办 / 常用网站
        </p>
      </div>
      <TimeClock />
    </div>
  </div>
</template>
