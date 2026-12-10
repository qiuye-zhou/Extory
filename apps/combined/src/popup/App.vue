<script setup lang="ts">
import { onMounted, ref } from 'vue'
import webExtensionPolyfill from 'webextension-polyfill'

import BottomOperation from '@qiuyetab/popup/components/BottomOperation.vue'
import HeadArea from '@qiuyetab/popup/components/HeadArea.vue'

// 使用 browser API
const browser = webExtensionPolyfill

const HISTORY_KEY = 'fullshot:history'
const HISTORY_LIMIT_KEY = 'fullshot:history-limit'
const LAST_JOB_KEY = 'fullshot:last-job'
const DEFAULT_HISTORY_LIMIT = 5
const MAX_HISTORY_LIMIT = 20

interface HistoryEntry {
  id: string
  title?: string
  url?: string
  createdAt: number
}

interface LastJob {
  id?: string
  title?: string
  createdAt?: number
}

const tip = ref('')
const history = ref<HistoryEntry[]>([])
const historyOpen = ref(false)
const historyLimit = ref(DEFAULT_HISTORY_LIMIT)

function showTip(message: string) {
  tip.value = message
  setTimeout(() => {
    tip.value = ''
  }, 2500)
}

interface MessageResult {
  ok?: boolean
  error?: string
}

// 校验 URL 协议安全性（与 qiuyetab 原行为一致）
const isOpenableUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

// 打开收藏网站（qiuyetab BottomOperation 事件）
const openSite = async (url: string) => {
  if (!isOpenableUrl(url)) {
    console.warn('拒绝打开非 http/https URL:', url)
    return
  }
  try {
    await browser.tabs.create({ url })
  } catch (err) {
    console.error('打开标签页失败:', err)
  }
  window.close()
}

// FullShot：当前页整页截图（background 会查询激活标签页并注入截图脚本）
const startCapture = async () => {
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'fullshot:start',
    })) as MessageResult | undefined
    if (res?.ok === false) {
      showTip(res.error || '截图启动失败')
      return
    }
    window.close()
  } catch (err) {
    showTip(err instanceof Error ? err.message : String(err))
  }
}

// FullShot：打开最近一次截图预览
const openLastCapture = async () => {
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'fullshot:open-last',
    })) as MessageResult | undefined
    if (res?.ok === false) {
      showTip(res.error || '暂无截图记录')
      return
    }
    window.close()
  } catch (err) {
    showTip(err instanceof Error ? err.message : String(err))
  }
}

// FullShot：打开指定历史截图
const openJob = async (item: HistoryEntry) => {
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'fullshot:open-job',
      jobId: item.id,
    })) as MessageResult | undefined
    if (res?.ok === false) {
      showTip(res.error || '该截图数据已被清理，请重新截图')
      return
    }
    window.close()
  } catch (err) {
    showTip(err instanceof Error ? err.message : String(err))
  }
}

// 读取历史记录与保留条数；旧版本仅有 last-job 时迁移为一条历史
const loadHistory = async () => {
  try {
    const all = (await browser.storage.local.get([
      HISTORY_KEY,
      HISTORY_LIMIT_KEY,
      LAST_JOB_KEY,
    ])) as Record<string, unknown>

    const stored = all[HISTORY_KEY]
    history.value = Array.isArray(stored) ? (stored as HistoryEntry[]) : []

    const last = all[LAST_JOB_KEY] as LastJob | undefined
    if (!history.value.length && last?.id) {
      history.value = [
        {
          id: last.id,
          title: last.title || '未命名页面',
          createdAt: last.createdAt || 0,
        },
      ]
      await browser.storage.local.set({ [HISTORY_KEY]: history.value })
    }

    const storedLimit = Number(all[HISTORY_LIMIT_KEY])
    if (Number.isFinite(storedLimit) && storedLimit >= 1) {
      historyLimit.value = Math.min(MAX_HISTORY_LIMIT, Math.floor(storedLimit))
    }
  } catch (err) {
    console.error(err)
  }
}

// 保存保留条数，并把超出部分的截图数据一并清理
const saveHistoryLimit = async () => {
  const raw = Math.floor(Number(historyLimit.value))
  const limit =
    Number.isFinite(raw) && raw >= 1
      ? Math.min(MAX_HISTORY_LIMIT, raw)
      : DEFAULT_HISTORY_LIMIT
  historyLimit.value = limit

  try {
    await browser.storage.local.set({ [HISTORY_LIMIT_KEY]: limit })
    if (history.value.length <= limit) return

    const removed = history.value.slice(limit)
    history.value = history.value.slice(0, limit)
    await browser.storage.local.set({ [HISTORY_KEY]: history.value })
    await browser.storage.local.remove(
      removed.map((item) => `fullshot:job:${item.id}`),
    )
  } catch (err) {
    console.error(err)
  }
}

function formatTime(timestamp: number): string {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  const pad = (value: number) => String(value).padStart(2, '0')
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const isToday = date.toDateString() === new Date().toDateString()
  return isToday
    ? `今天 ${time}`
    : `${date.getMonth() + 1}-${pad(date.getDate())} ${time}`
}

onMounted(loadHistory)

// CodeTool：打开编码工具面板窗口（与原右键菜单行为一致）
const openPanel = async () => {
  try {
    await browser.windows.create({
      url: browser.runtime.getURL('dist/panel/index.html'),
      type: 'popup',
      width: 1040,
      height: 720,
    })
    window.close()
  } catch (err) {
    showTip(err instanceof Error ? err.message : String(err))
  }
}

const tools = [
  { label: '整页截图', action: startCapture },
  { label: '最近截图', action: openLastCapture },
  { label: '编码工具', action: openPanel },
]
</script>

<template>
  <div
    class="w-80 bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900"
  >
    <!-- 头部区域（qiuyetab：时钟） -->
    <HeadArea />

    <!-- 工具入口（FullShot / CodeTool） -->
    <div class="p-4 border-b border-gray-200 dark:border-gray-700">
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="tool in tools"
          :key="tool.label"
          class="flex flex-col items-center justify-center rounded-lg bg-white px-2 py-3 text-xs text-gray-600 transition-colors cursor-pointer hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
          @click="tool.action"
        >
          {{ tool.label }}
        </button>
      </div>
      <div class="mt-3 rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
        <button
          type="button"
          class="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-gray-600 transition-colors cursor-pointer hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
          :aria-expanded="historyOpen"
          @click="historyOpen = !historyOpen"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-3.5 w-3.5 text-gray-400"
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
            class="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500 dark:bg-gray-700 dark:text-gray-300"
          >
            {{ history.length }}
          </span>
          <svg
            viewBox="0 0 24 24"
            class="ml-auto h-3.5 w-3.5 text-gray-400 transition-transform"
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
          class="border-t border-gray-100 px-2 pt-1.5 pb-2 dark:border-gray-700"
        >
          <div
            class="flex items-center justify-between px-1 pb-1 text-[10px] text-gray-400"
          >
            <span>最多保留</span>
            <label class="flex items-center gap-1">
              <input
                v-model.number="historyLimit"
                type="number"
                min="1"
                :max="MAX_HISTORY_LIMIT"
                step="1"
                class="w-10 rounded-md border border-gray-200 bg-white px-1 py-0.5 text-center text-[10px] text-gray-600 outline-none focus:border-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
                @change="saveHistoryLimit"
              />
              <span>条</span>
            </label>
          </div>

          <ul v-if="history.length" class="max-h-40 space-y-0.5 overflow-y-auto">
            <li v-for="item in history" :key="item.id">
              <button
                type="button"
                class="flex w-full flex-col items-start gap-0.5 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700"
                @click="openJob(item)"
              >
                <span
                  class="w-full truncate text-[11px] font-medium text-gray-700 dark:text-gray-200"
                >
                  {{ item.title || '未命名页面' }}
                </span>
                <span class="text-[10px] text-gray-400">
                  {{ formatTime(item.createdAt) }}
                </span>
              </button>
            </li>
          </ul>
          <p v-else class="px-1 pt-2 pb-1 text-[11px] text-gray-400">
            暂无历史记录，截图完成后会显示在这里
          </p>
        </div>
      </div>

      <p v-if="tip" class="mt-2 text-xs text-red-500">{{ tip }}</p>
    </div>

    <!-- 底部收藏网站（qiuyetab） -->
    <BottomOperation @open-site="openSite" />
  </div>
</template>
