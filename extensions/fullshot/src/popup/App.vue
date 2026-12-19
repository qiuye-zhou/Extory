<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import logoMark from '@/assets/logo-mark.png'
import { useGlobalStore } from './store/modules/global'
import { useTheme } from '@extory/shared/theme'
import ThemeToggle from '@extory/shared/ui/ThemeToggle.vue'
import {
  DEFAULT_HISTORY_LIMIT,
  MAX_HISTORY_LIMIT,
  formatHistoryTime,
  loadHistoryState,
  saveHistoryLimit,
  type FullshotHistoryEntry,
} from '@extory/shared'

interface StoredError {
  message: string
  time: number
}

const globalStore = useGlobalStore()
const { initTheme, disposeTheme } = useTheme()

const errorMessage = ref('')
const jobTitle = ref('')
const busy = ref(false)
const notice = ref('')
const history = ref<FullshotHistoryEntry[]>([])
const historyOpen = ref(false)
const historyLimit = ref(DEFAULT_HISTORY_LIMIT)

onMounted(async () => {
  initTheme()
  try {
    const state = await loadHistoryState()
    history.value = state.history
    historyLimit.value = state.limit
    if (state.lastJob?.id) {
      jobTitle.value = state.lastJob.title || '未命名页面'
    }

    const error = (await browser.storage.local.get('fullshot:error'))[
      'fullshot:error'
    ] as StoredError | undefined
    if (error?.message) errorMessage.value = error.message
  } catch (err) {
    console.error(err)
  }
})

onUnmounted(disposeTheme)

async function startCapture() {
  if (busy.value) return
  busy.value = true
  notice.value = '正在启动截图，请保持页面在前台…'
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'fullshot:start',
    })) as { ok?: boolean; error?: string } | undefined
    if (res && res.ok === false) {
      notice.value = res.error || '启动失败，请刷新页面后重试'
    } else {
      notice.value = '截图进行中，完成后会自动打开预览页'
    }
  } catch (err) {
    notice.value = (err as Error)?.message || '启动失败'
  } finally {
    busy.value = false
  }
}

async function openLast() {
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'fullshot:open-last',
    })) as { ok?: boolean; error?: string } | undefined
    if (res && res.ok === false) {
      notice.value = res.error || '暂无截图记录'
    } else {
      window.close()
    }
  } catch (err) {
    notice.value = (err as Error)?.message || '打开失败'
  }
}

async function openJob(item: FullshotHistoryEntry) {
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'fullshot:open-job',
      jobId: item.id,
    })) as { ok?: boolean; error?: string } | undefined
    if (res && res.ok === false) {
      notice.value = res.error || '该截图数据已被清理，请重新截图'
    } else {
      window.close()
    }
  } catch (err) {
    notice.value = (err as Error)?.message || '打开失败'
  }
}

async function updateHistoryLimit() {
  try {
    const next = await saveHistoryLimit(historyLimit.value, history.value)
    history.value = next.history
    historyLimit.value = next.limit
  } catch (err) {
    console.error(err)
  }
}
</script>

<template>
  <div class="w-80 bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">
    <div class="flex items-center gap-3 px-4 pt-4">
      <img :src="logoMark" alt="FullShot" class="h-9 w-9 shrink-0" />
      <div>
        <h1 class="text-sm font-semibold leading-tight">FullShot</h1>
        <p class="text-[11px] text-gray-400 dark:text-gray-500">
          整页截图 → 预览编辑 → 导出 PDF
        </p>
      </div>
      <ThemeToggle class="ml-auto" />
    </div>

    <div class="px-4 pt-4">
      <button
        type="button"
        class="w-full rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-300 dark:focus-visible:ring-gray-100/70"
        :disabled="busy"
        @click="startCapture"
      >
        {{ busy ? '正在启动…' : '开始整页截图' }}
      </button>

      <button
        type="button"
        class="mt-2 w-full rounded-lg border border-gray-200 bg-white px-4 py-2 text-xs font-medium text-gray-600 transition-colors hover:border-gray-400 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:border-gray-600 dark:hover:text-gray-100 dark:focus-visible:ring-gray-100/70"
        :disabled="!jobTitle"
        :title="jobTitle || undefined"
        @click="openLast"
      >
        <span class="block truncate">
          {{ jobTitle ? `打开上次预览 · ${jobTitle}` : '暂无上次截图' }}
        </span>
      </button>

      <div class="mt-2 rounded-xl border border-gray-200 dark:border-gray-800">
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
          :aria-expanded="historyOpen"
          @click="historyOpen = !historyOpen"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-3.5 w-3.5 text-gray-400 dark:text-gray-500"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          最近记录
          <span
            v-if="history.length"
            class="rounded-full bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 dark:text-gray-300"
          >
            {{ history.length }}
          </span>
          <svg
            viewBox="0 0 24 24"
            class="ml-auto h-3.5 w-3.5 text-gray-400 dark:text-gray-500 transition"
            :class="historyOpen ? 'rotate-180' : ''"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        <div
          v-if="historyOpen"
          class="border-t border-gray-200 dark:border-gray-800 px-2 pt-1.5 pb-2"
        >
          <div
            class="flex items-center justify-between px-1 pb-1 text-[10px] text-gray-400 dark:text-gray-500"
          >
            <span>最多保留</span>
            <label class="flex items-center gap-1">
              <input
                v-model.number="historyLimit"
                type="number"
                min="1"
                :max="MAX_HISTORY_LIMIT"
                step="1"
                class="w-10 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 px-1 py-0.5 text-center text-[10px] text-gray-600 dark:text-gray-300 outline-none focus:border-gray-900 dark:focus:border-gray-100"
                @change="updateHistoryLimit"
              />
              <span>条</span>
            </label>
          </div>

          <ul
            v-if="history.length"
            class="max-h-40 space-y-0.5 overflow-y-auto"
          >
            <li v-for="item in history" :key="item.id">
              <button
                type="button"
                class="flex w-full flex-col items-start gap-0.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-gray-100 dark:hover:bg-gray-800"
                @click="openJob(item)"
              >
                <span
                  class="w-full truncate text-[11px] font-medium text-gray-700 dark:text-gray-300"
                >
                  {{ item.title || '未命名页面' }}
                </span>
                <span class="text-[10px] text-gray-400 dark:text-gray-500">
                  {{ formatHistoryTime(item.createdAt) }}
                </span>
              </button>
            </li>
          </ul>
          <p
            v-else
            class="px-1 pt-2 pb-1 text-[11px] text-gray-400 dark:text-gray-500"
          >
            暂无历史记录，截图完成后会显示在这里
          </p>
        </div>
      </div>

      <p
        v-if="notice"
        class="mt-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-[11px] leading-relaxed text-gray-600 dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-400"
      >
        {{ notice }}
      </p>

      <p
        v-if="errorMessage"
        class="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-relaxed text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
      >
        上次失败：{{ errorMessage }}
      </p>
    </div>

    <div class="mt-4 border-t border-gray-200 px-4 py-3 dark:border-gray-800">
      <ul
        class="space-y-1.5 text-[11px] leading-relaxed text-gray-500 dark:text-gray-400"
      >
        <li>· 自动滚动加载懒加载图片，再逐屏拼接</li>
        <li>· 自动隐藏固定悬浮头部，避免重复出现</li>
        <li>· 也可在网页上右键 → 整页截图并生成 PDF</li>
      </ul>
      <p class="mt-2 text-[10px] text-gray-300 dark:text-gray-600">
        v{{ globalStore.appVersion }}
      </p>
    </div>
  </div>
</template>
