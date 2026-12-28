<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import webExtensionPolyfill from 'webextension-polyfill'
import {
  DEFAULT_HISTORY_LIMIT,
  MAX_HISTORY_LIMIT,
  formatHistoryTime,
  getDeskpetEnabled,
  getNewtabEnabled,
  loadHistoryState,
  saveHistoryLimit,
  setDeskpetEnabled,
  setNewtabEnabled,
  type FullshotHistoryEntry,
} from '@extory/shared'
import { useTheme } from '@extory/shared/theme'
import ThemeToggle from '@extory/shared/ui/ThemeToggle.vue'

import BottomOperation from '@qiuyetab/popup/components/BottomOperation.vue'
import TimeClock from '@qiuyetab/popup/components/TimeClock.vue'
import { useGlobalStore } from '@qiuyetab/popup/store/modules/global'
import logoMark from '@/assets/logo-mark.png'

// 使用 browser API
const browser = webExtensionPolyfill

const globalStore = useGlobalStore()
const { initTheme, disposeTheme } = useTheme()

const tip = ref('')
const captureBusy = ref(false)
const history = ref<FullshotHistoryEntry[]>([])
const historyOpen = ref(false)
const historyLimit = ref(DEFAULT_HISTORY_LIMIT)
const newtabEnabled = ref(true)
const newtabSaving = ref(false)
const deskpetEnabled = ref(false)
const deskpetSaving = ref(false)

let tipTimer: ReturnType<typeof setTimeout> | undefined

function showTip(message: string) {
  tip.value = message
  if (tipTimer !== undefined) clearTimeout(tipTimer)
  tipTimer = setTimeout(() => {
    tip.value = ''
    tipTimer = undefined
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
    return
  }
  window.close()
}

// FullShot：当前页整页截图（background 会查询激活标签页并注入截图脚本）
const startCapture = async () => {
  if (captureBusy.value) return
  captureBusy.value = true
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
  } finally {
    captureBusy.value = false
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
const openJob = async (item: FullshotHistoryEntry) => {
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

// 读取历史记录与保留条数（共用 @extory/shared 的实现，避免与独立版漂移）
const loadHistory = async () => {
  try {
    const state = await loadHistoryState()
    history.value = state.history
    historyLimit.value = state.limit
  } catch (err) {
    console.error(err)
  }
}

// 保存保留条数，并把超出部分的截图数据一并清理
const saveLimit = async () => {
  try {
    const next = await saveHistoryLimit(historyLimit.value, history.value)
    history.value = next.history
    historyLimit.value = next.limit
  } catch (err) {
    console.error(err)
  }
}

// 读取自定义新标签页开关
const loadNewtabSetting = async () => {
  try {
    newtabEnabled.value = await getNewtabEnabled()
  } catch (err) {
    console.error(err)
  }
}

// 保存自定义新标签页开关
const toggleNewtab = async () => {
  if (newtabSaving.value) return
  newtabSaving.value = true
  const next = !newtabEnabled.value
  try {
    await setNewtabEnabled(next)
    newtabEnabled.value = next
  } catch (err) {
    console.error(err)
    showTip('保存新标签页设置失败')
  } finally {
    newtabSaving.value = false
  }
}

// 读取桌宠开关
const loadDeskpetSetting = async () => {
  try {
    deskpetEnabled.value = await getDeskpetEnabled()
  } catch (err) {
    console.error(err)
  }
}

// 保存桌宠开关
const toggleDeskpet = async () => {
  if (deskpetSaving.value) return
  deskpetSaving.value = true
  const next = !deskpetEnabled.value
  try {
    await setDeskpetEnabled(next)
    deskpetEnabled.value = next
  } catch (err) {
    console.error(err)
    showTip('保存桌宠设置失败')
  } finally {
    deskpetSaving.value = false
  }
}

// 打开桌宠设置页
const openDeskpetSettings = async () => {
  try {
    await browser.tabs.create({
      url: browser.runtime.getURL('dist/options/index.html'),
    })
    window.close()
  } catch (err) {
    showTip(err instanceof Error ? err.message : String(err))
  }
}

onMounted(() => {
  initTheme()
  void loadHistory()
  void loadNewtabSetting()
  void loadDeskpetSetting()
})

onUnmounted(() => {
  disposeTheme()
  if (tipTimer !== undefined) clearTimeout(tipTimer)
})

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
  { id: 'capture', label: '整页截图', action: startCapture },
  { id: 'history', label: '最近截图', action: openLastCapture },
  { id: 'panel', label: '编码工具', action: openPanel },
]
</script>

<template>
  <div
    class="w-80 bg-linear-to-br from-gray-50 to-gray-100 text-gray-900 dark:from-gray-800 dark:to-gray-900 dark:text-gray-100"
  >
    <!-- 头部区域：品牌 + 版本 + 时钟 + 主题切换 -->
    <header class="border-b border-gray-200 p-4 dark:border-gray-800">
      <div class="flex items-center gap-3">
        <img :src="logoMark" alt="Extory" class="h-9 w-9 shrink-0" />
        <div class="min-w-0 flex-1">
          <div class="mb-0.5 flex items-center gap-2">
            <h1
              class="truncate text-base font-bold text-gray-800 dark:text-gray-100"
            >
              Extory 工具箱
            </h1>
            <span
              class="shrink-0 rounded-full bg-gray-200/70 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 tabular-nums dark:bg-gray-700 dark:text-gray-300"
            >
              v{{ globalStore.appVersion }}
            </span>
          </div>
          <p class="truncate text-[11px] text-gray-500 dark:text-gray-400">
            整页截图 · 编码工具 · 新标签页 · 桌宠
          </p>
        </div>
        <TimeClock />
        <ThemeToggle />
      </div>
    </header>

    <!-- 工具入口（FullShot / CodeTool） -->
    <div class="border-b border-gray-200 p-4 dark:border-gray-800">
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="tool in tools"
          :key="tool.id"
          type="button"
          class="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-gray-200/80 bg-white px-2 py-3 text-xs font-medium text-gray-600 transition-colors hover:border-gray-300 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-gray-600 dark:hover:bg-gray-700 dark:focus-visible:ring-gray-100/70"
          :disabled="tool.id === 'capture' && captureBusy"
          @click="tool.action"
        >
          <svg
            v-if="tool.id === 'capture'"
            viewBox="0 0 24 24"
            class="h-5 w-5 text-gray-500 dark:text-gray-300"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="8.5" cy="10" r="1.5" />
            <path d="m21 15-5-5L5 19" />
          </svg>
          <svg
            v-else-if="tool.id === 'history'"
            viewBox="0 0 24 24"
            class="h-5 w-5 text-gray-500 dark:text-gray-300"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          <svg
            v-else
            viewBox="0 0 24 24"
            class="h-5 w-5 text-gray-500 dark:text-gray-300"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m8 8-4 4 4 4" />
            <path d="m16 8 4 4-4 4" />
            <path d="m13.5 6-3 12" />
          </svg>
          <span>{{
            tool.id === 'capture' && captureBusy ? '启动中…' : tool.label
          }}</span>
        </button>
      </div>

      <div
        class="mt-3 rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800"
      >
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:text-gray-200 dark:hover:bg-gray-700 dark:focus-visible:ring-gray-100/70"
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
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          最近记录
          <span
            v-if="history.length"
            class="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500 tabular-nums dark:bg-gray-700 dark:text-gray-300"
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
            aria-hidden="true"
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
                aria-label="最多保留的历史记录条数"
                class="w-10 rounded-md border border-gray-200 bg-white px-1 py-0.5 text-center text-[10px] text-gray-600 tabular-nums outline-none focus:border-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200 dark:focus:border-gray-100"
                @change="saveLimit"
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
                class="flex w-full flex-col items-start gap-0.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:hover:bg-gray-700 dark:focus-visible:ring-gray-100/70"
                :title="item.title || '未命名页面'"
                @click="openJob(item)"
              >
                <span
                  class="w-full truncate text-[11px] font-medium text-gray-700 dark:text-gray-200"
                >
                  {{ item.title || '未命名页面' }}
                </span>
                <span class="text-[10px] text-gray-400 tabular-nums">
                  {{ formatHistoryTime(item.createdAt) }}
                </span>
              </button>
            </li>
          </ul>
          <p v-else class="px-1 pt-2 pb-1 text-[11px] text-gray-400">
            暂无历史记录，截图完成后会显示在这里
          </p>
        </div>
      </div>

      <div
        class="mt-2 flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
      >
        <div class="min-w-0">
          <p class="text-xs font-medium text-gray-600 dark:text-gray-200">
            自定义新标签页
          </p>
          <p class="mt-0.5 text-[10px] text-gray-400">
            关闭后使用浏览器默认新标签页
          </p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="newtabEnabled"
          aria-label="启用自定义新标签页"
          :disabled="newtabSaving"
          class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-gray-100/70"
          :class="
            newtabEnabled
              ? 'bg-gray-900 dark:bg-gray-100'
              : 'bg-gray-300 dark:bg-gray-700'
          "
          @click="toggleNewtab"
        >
          <span
            class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all dark:bg-gray-900"
            :class="newtabEnabled ? 'left-[18px]' : 'left-0.5'"
          />
        </button>
      </div>

      <div
        class="mt-2 flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
      >
        <div class="min-w-0">
          <p class="text-xs font-medium text-gray-600 dark:text-gray-200">
            桌面宠物
          </p>
          <p class="mt-0.5 text-[10px] text-gray-400">
            网页悬浮形象 · 支持 AI 对话
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            title="桌宠设置"
            aria-label="打开桌宠设置"
            class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:hover:bg-gray-700 dark:hover:text-gray-200 dark:focus-visible:ring-gray-100/70"
            @click="openDeskpetSettings"
          >
            <svg
              viewBox="0 0 24 24"
              class="h-4 w-4"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1"
              />
            </svg>
          </button>
          <button
            type="button"
            role="switch"
            :aria-checked="deskpetEnabled"
            aria-label="启用桌面宠物"
            :disabled="deskpetSaving"
            class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-gray-100/70"
            :class="
              deskpetEnabled
                ? 'bg-gray-900 dark:bg-gray-100'
                : 'bg-gray-300 dark:bg-gray-700'
            "
            @click="toggleDeskpet"
          >
            <span
              class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all dark:bg-gray-900"
              :class="deskpetEnabled ? 'left-[18px]' : 'left-0.5'"
            />
          </button>
        </div>
      </div>

      <p
        v-if="tip"
        class="mt-2 text-xs text-red-500"
        role="status"
        aria-live="polite"
      >
        {{ tip }}
      </p>
    </div>

    <!-- 底部收藏网站（qiuyetab） -->
    <BottomOperation @open-site="openSite" />
  </div>
</template>
