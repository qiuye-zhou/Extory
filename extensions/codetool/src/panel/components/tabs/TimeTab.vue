<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { parseTimeInput, nowSnapshot, type TimeInfo } from '../../utils/time'
import CopyButton from '../CopyButton.vue'

const input = ref('')

const info = computed<TimeInfo>(() => parseTimeInput(input.value))

// 实时当前时间
const now = ref<TimeInfo>(nowSnapshot())
let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  timer = setInterval(() => (now.value = nowSnapshot()), 1000)
})
onUnmounted(() => {
  if (timer) clearInterval(timer)
})

const DETECT_LABEL: Record<string, string> = {
  'unix-seconds': 'Unix 秒',
  'unix-ms': 'Unix 毫秒',
  date: '日期字符串',
  unknown: '未识别',
}

const ROWS = computed(() => {
  const i = info.value
  if (!i.date) return []
  return [
    { label: 'Unix 秒', value: String(i.unixSeconds) },
    { label: 'Unix 毫秒', value: String(i.unixMs) },
    { label: 'ISO 8601', value: i.iso ?? '' },
    { label: '本地时间', value: i.local ?? '' },
    { label: 'UTC', value: i.utc ?? '' },
    { label: '相对', value: i.relative ?? '' },
  ]
})

function useNow() {
  input.value = String(Math.floor(Date.now() / 1000))
}
</script>

<template>
  <div class="h-full flex flex-col p-3 gap-2">
    <!-- 输入 -->
    <div class="flex flex-col gap-1">
      <div
        class="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400"
      >
        <span>输入时间戳或日期</span>
        <button
          class="rounded-md px-1.5 py-0.5 text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
          @click="useNow"
        >
          使用当前 Unix 秒
        </button>
      </div>
      <div class="flex gap-2">
        <input
          v-model="input"
          spellcheck="false"
          placeholder="如 1717200000、1717200000000 或 2026-01-01T12:00:00Z"
          class="flex-1 rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-3 py-2 text-sm font-mono-code outline-none transition-colors focus:border-gray-900 dark:focus:border-gray-100"
        />
      </div>
    </div>

    <!-- 当前时间参考 + 识别结果 -->
    <div
      class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400"
    >
      <span>当前：{{ now.unixSeconds }}（秒） / {{ now.unixMs }}（毫秒）</span>
      <span class="text-gray-400 dark:text-gray-500">{{ now.local }}</span>
      <span
        v-if="info.detected !== 'unknown'"
        class="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300"
      >
        识别为 {{ DETECT_LABEL[info.detected] }}
      </span>
    </div>

    <div
      v-if="info.error"
      class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-200"
    >
      {{ info.error }}
    </div>

    <!-- 结果卡片 -->
    <div
      class="flex-1 min-h-0 overflow-auto grid grid-cols-1 sm:grid-cols-2 gap-2"
    >
      <div
        v-for="row in ROWS"
        :key="row.label"
        class="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden flex flex-col"
      >
        <div
          class="flex items-center justify-between gap-2 border-b border-gray-100 bg-gray-50/80 px-3 py-1.5 text-xs font-medium dark:border-gray-700/60 dark:bg-gray-900/50"
        >
          <span>{{ row.label }}</span>
          <CopyButton :text="row.value" />
        </div>
        <code
          class="px-3 py-2 text-sm font-mono-code text-gray-700 break-all tabular-nums dark:text-gray-300"
          >{{ row.value }}</code
        >
      </div>
    </div>
  </div>
</template>
