<script setup lang="ts">
import { computed } from 'vue'
import { Icon } from '@iconify/vue'
import { useGlobalStore } from '../store/modules/global'
import { storeToRefs } from 'pinia'

const global = useGlobalStore()
const { appVersion, buildTime } = storeToRefs(global)

// 缓存日期格式化，避免每次渲染重新创建 Date 对象
const formattedBuildTime = computed(() =>
  new Date(buildTime.value).toLocaleDateString('zh-CN'),
)

const AUTHOR_URL = 'https://github.com/qiuye-zhou'

const emit = defineEmits<{ openSite: [url: string] }>()
</script>
<template>
  <div class="border-t border-gray-200 p-4 dark:border-gray-800">
    <div
      class="flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-gray-400"
    >
      <button
        type="button"
        class="flex cursor-pointer items-center gap-1 rounded-md px-1 py-0.5 transition-colors hover:text-gray-800 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:hover:text-gray-200 dark:focus-visible:ring-gray-100/70"
        @click="emit('openSite', AUTHOR_URL)"
      >
        <Icon icon="mdi:github" />
        秋叶
      </button>
      <span class="text-gray-300 dark:text-gray-600">|</span>
      <span class="tabular-nums">v{{ appVersion }}</span>
      <span class="text-gray-300 dark:text-gray-600">|</span>
      <span class="tabular-nums">{{ formattedBuildTime }}</span>
    </div>
  </div>
</template>
