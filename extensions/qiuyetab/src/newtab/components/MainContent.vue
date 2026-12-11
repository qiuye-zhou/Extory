<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { Icon } from '@iconify/vue'
import { useSettingsStore } from '../store/modules/settings'
import { storeToRefs } from 'pinia'
import { getSearchUrl } from '@/config/searchEngines'
import {
  getStorageValue,
  getSearchSuggestions,
  addSearchHistory,
  removeSearchHistory,
  isFaviconUrl,
} from '@/utils'
import type { SearchSuggestion } from '@/utils'
import { useFavoriteSites } from '@/composables/useFavoriteSites'
import { useDragSort } from '@/composables/useDragSort'

defineEmits<{
  openFavoriteSettings: []
}>()

const settings = useSettingsStore()
const { isSettingsLoaded, showTimeDisplay, searchBarPositionY } =
  storeToRefs(settings)

// 响应式数据
const searchQuery = ref('')
const searchInputRef = ref<HTMLInputElement | null>(null)
const currentTime = ref('')
const currentDate = ref('')
const greeting = ref('')
const suggestions = ref<SearchSuggestion[]>([])
const showSuggestions = ref(false)
const selectedSuggestionIndex = ref(-1)

// 记录加载失败的 favicon，用于降级到图标
const failedFavicons = ref(new Set<string>())
const onFaviconError = (favicon: string) => {
  failedFavicons.value.add(favicon)
}

// 常用网站（单例 composable，与 FavoriteSitesSettings 共享同一个 ref）
const {
  sites: favoriteSites,
  loadSites: loadFavoriteSites,
  saveSites: saveFavoriteSites,
  startWatching,
  stopWatching,
} = useFavoriteSites()

// 拖拽排序
const {
  dragIndex,
  dragOverIndex,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
} = useDragSort(favoriteSites, saveFavoriteSites)

let timeInterval: ReturnType<typeof setInterval> | undefined
let debounceTimer: ReturnType<typeof setTimeout> | null = null

// 常见 TLD 列表，用于区分 URL 和普通搜索文本
const COMMON_TLDS = [
  'com',
  'cn',
  'net',
  'org',
  'io',
  'dev',
  'app',
  'me',
  'co',
  'cc',
  'info',
  'biz',
  'xyz',
  'top',
  'site',
  'online',
  'store',
  'tech',
  'edu',
  'gov',
  'mil',
  'int',
  // 国家/地区
  'uk',
  'us',
  'de',
  'fr',
  'jp',
  'kr',
  'ru',
  'au',
  'ca',
  'in',
  'br',
  'it',
  'es',
  'nl',
  'se',
  'no',
  'fi',
  'dk',
  'pl',
  'cz',
  'at',
  'ch',
  'be',
  'ie',
  'pt',
  'gr',
  'nz',
  'za',
  'sg',
  'hk',
  'tw',
  'mo',
]

// 时间更新
const updateTime = () => {
  const now = new Date()
  currentTime.value = now.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  })
  currentDate.value = now.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })

  const hour = now.getHours()
  if (hour < 6) {
    greeting.value = '深夜了，注意休息'
  } else if (hour < 12) {
    greeting.value = '早上好'
  } else if (hour < 18) {
    greeting.value = '下午好'
  } else {
    greeting.value = '晚上好'
  }
}

// 搜索建议异步请求 ID，防止竞态条件
let suggestionGeneration = 0

// 获取搜索推荐
const fetchSuggestions = async (query: string) => {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
  }

  debounceTimer = setTimeout(async () => {
    const gen = ++suggestionGeneration
    const result = await getSearchSuggestions(query)
    // 只有当本次请求仍然是最新请求时才更新结果
    if (gen === suggestionGeneration) {
      suggestions.value = result
      showSuggestions.value = result.length > 0
      selectedSuggestionIndex.value = -1
    }
  }, 200)
}

// 判断输入是否是 URL（需要有协议，或最后一段 TLD 在常见列表中）
const isLikelyUrl = (text: string): boolean => {
  // 有协议前缀，直接判定为 URL
  if (/^https?:\/\//i.test(text)) return true
  // 必须包含至少一个点
  if (!text.includes('.')) return false
  // 提取最后一段 TLD（忽略路径和端口）
  const hostPart = text.split('/')[0]!.split(':')[0]!
  const parts = hostPart.split('.')
  if (parts.length < 2) return false
  const tld = parts[parts.length - 1]!.toLowerCase()
  return COMMON_TLDS.includes(tld)
}

// 搜索功能
const handleSearch = async (query?: string) => {
  const searchText = query || searchQuery.value.trim()
  if (!searchText) return

  // 搜索历史异步写入，不阻塞跳转
  void addSearchHistory(searchText)

  if (isLikelyUrl(searchText)) {
    const url = searchText.startsWith('http')
      ? searchText
      : `https://${searchText}`
    window.open(url, '_self')
  } else {
    // 搜索时实时获取最新的搜索引擎设置
    const engine = await getStorageValue<string>('searchEngine', 'baidu')
    const searchUrl = getSearchUrl(engine, searchText)
    window.open(searchUrl, '_self')
  }

  // 清空搜索框和推荐
  searchQuery.value = ''
  showSuggestions.value = false
}

// 删除单条搜索历史
const handleRemoveHistory = async (text: string) => {
  await removeSearchHistory(text)
  // 刷新推荐列表
  await fetchSuggestions(searchQuery.value)
}

// 滚动到当前选中的搜索建议项
const scrollToSelectedSuggestion = async () => {
  await nextTick()
  document
    .querySelector(`[data-suggestion-index="${selectedSuggestionIndex.value}"]`)
    ?.scrollIntoView({ block: 'nearest' })
}

// 键盘导航
const handleKeydown = (e: KeyboardEvent) => {
  if (!showSuggestions.value || suggestions.value.length === 0) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      fetchSuggestions(searchQuery.value)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      handleSearch()
    }
    return
  }

  switch (e.key) {
    default:
      break
    case 'ArrowDown':
      e.preventDefault()
      selectedSuggestionIndex.value =
        selectedSuggestionIndex.value < suggestions.value.length - 1
          ? selectedSuggestionIndex.value + 1
          : 0
      scrollToSelectedSuggestion()
      break
    case 'ArrowUp':
      e.preventDefault()
      selectedSuggestionIndex.value =
        selectedSuggestionIndex.value > 0
          ? selectedSuggestionIndex.value - 1
          : suggestions.value.length - 1
      scrollToSelectedSuggestion()
      break
    case 'Enter':
      e.preventDefault()
      if (selectedSuggestionIndex.value >= 0) {
        const selectedSuggestion =
          suggestions.value[selectedSuggestionIndex.value]
        if (selectedSuggestion) {
          handleSearch(selectedSuggestion.text)
        }
      } else {
        handleSearch()
      }
      break
    case 'Escape':
      e.preventDefault()
      showSuggestions.value = false
      break
  }
}

// 是否存在覆盖层（设置面板、待办弹窗等），用于避免搜索框抢占焦点
const hasOverlayOpen = () =>
  Boolean(document.querySelector('[role="dialog"], .fixed.inset-0'))

// 统一的文档点击处理：关闭推荐 + 空白区域聚焦搜索框
const handleDocumentClick = (e: MouseEvent) => {
  const target = e.target as HTMLElement

  // 点击搜索区域外部时关闭推荐
  if (!target.closest('.search-container')) {
    showSuggestions.value = false
  }

  // 有弹层时不要抢焦点，否则会把焦点从弹窗里拽出来
  if (hasOverlayOpen()) return

  // 点击空白区域时聚焦搜索框
  const el = searchInputRef.value
  if (el) {
    if (
      target.closest('.search-container') ||
      target.closest('button') ||
      target.closest('a') ||
      target.closest('[draggable]') ||
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT'
    ) {
      return
    }
    el.focus()
  }
}

// 打开常用网站
const openSite = (url: string) => {
  window.open(url, '_self')
}

// 监听搜索词变化
watch(searchQuery, (newQuery) => {
  fetchSuggestions(newQuery)
})

// 监听全局键盘事件，用户打字时自动聚焦搜索框并输入
const handleGlobalKeydown = (e: KeyboardEvent) => {
  const el = searchInputRef.value
  if (!el) return
  // 如果当前焦点已在输入框/文本区域/选择框中，不处理
  const active = document.activeElement
  if (
    active?.tagName === 'INPUT' ||
    active?.tagName === 'TEXTAREA' ||
    active?.tagName === 'SELECT' ||
    (active as HTMLElement)?.isContentEditable
  ) {
    return
  }
  // 如果有模态框/覆盖层打开（如 TodoList、SettingsPanel），不劫持键盘
  if (hasOverlayOpen()) {
    return
  }
  // 忽略修饰键、功能键、快捷键
  if (e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key.length > 1 && e.key !== 'Backspace') return
  // 聚焦搜索框，如果是可输入字符则追加到搜索词
  el.focus()
  if (e.key === 'Backspace') {
    searchQuery.value = searchQuery.value.slice(0, -1)
  } else if (e.key.length === 1) {
    searchQuery.value += e.key
  }
  e.preventDefault()
}

// 用户切回此标签页时，自动聚焦搜索框
let focusTimer: ReturnType<typeof setTimeout> | null = null
const handleWindowFocus = () => {
  if (focusTimer) clearTimeout(focusTimer)
  focusTimer = setTimeout(() => {
    if (hasOverlayOpen()) return
    const el = searchInputRef.value
    if (el && document.activeElement !== el) {
      el.focus()
    }
  }, 100)
}

// 监听时间显示设置变化，动态启停定时器
watch(showTimeDisplay, (show) => {
  clearInterval(timeInterval)
  timeInterval = undefined
  if (show) {
    updateTime()
    timeInterval = setInterval(updateTime, 1000)
  }
})

onMounted(() => {
  if (showTimeDisplay.value) {
    updateTime()
    timeInterval = setInterval(updateTime, 1000)
  }
  loadFavoriteSites()
  startWatching()
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleGlobalKeydown)
  window.addEventListener('focus', handleWindowFocus)
})

onUnmounted(() => {
  if (timeInterval) {
    clearInterval(timeInterval)
  }
  if (debounceTimer) {
    clearTimeout(debounceTimer)
  }
  if (focusTimer) {
    clearTimeout(focusTimer)
  }
  stopWatching()
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleGlobalKeydown)
  window.removeEventListener('focus', handleWindowFocus)
})
</script>
<template>
  <main class="w-full max-w-5xl px-6">
    <!-- 搜索区域 - 使用固定定位，X轴居中，Y轴可自定义 -->
    <!-- 用 v-show 代替 v-if，确保 input 在 DOM 中存在，autofocus 才能生效 -->
    <Transition name="search-slide">
      <div
        v-show="isSettingsLoaded"
        class="fixed left-1/2 w-full max-w-2xl px-6 z-10"
        :style="{
          top: `${searchBarPositionY}%`,
          transform: `translate(-50%, -${searchBarPositionY}%)`,
        }"
      >
        <!-- 时间显示 -->
        <div
          v-if="isSettingsLoaded && showTimeDisplay"
          class="mb-5 text-center"
        >
          <h1
            class="mb-3 text-5xl font-bold tracking-tight text-gray-700 tabular-nums sm:text-6xl dark:text-gray-200"
          >
            {{ currentTime }}
          </h1>
          <p class="mb-1.5 text-lg text-gray-500 sm:text-xl dark:text-gray-400">
            {{ currentDate }}
          </p>
          <p class="text-base text-gray-500 dark:text-gray-400">
            {{ greeting }}！
          </p>
        </div>

        <div class="search-container group relative">
          <input
            ref="searchInputRef"
            v-model="searchQuery"
            aria-label="搜索或输入网址"
            autocomplete="off"
            spellcheck="false"
            @keydown="handleKeydown"
            type="text"
            placeholder="搜索或输入网址"
            class="w-full rounded-3xl py-3 pr-16 pl-6 text-lg text-gray-700 placeholder-gray-400 transition-all duration-500 ease-out sm:text-xl dark:text-gray-200 dark:placeholder-gray-500"
            style="box-shadow: 0 10px 40px -10px rgba(0, 0, 0, 0.4)"
            autofocus
          />

          <!-- 搜索按钮 -->
          <button
            type="button"
            aria-label="搜索"
            class="absolute top-1/2 right-4 -translate-y-1/2 cursor-pointer rounded-full bg-linear-to-r from-blue-500 to-violet-500 p-2.5 text-white shadow-lg shadow-blue-500/25 transition-all duration-200 hover:from-blue-600 hover:to-violet-600 hover:shadow-blue-500/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 active:scale-95"
            @click="handleSearch()"
          >
            <Icon icon="mdi:magnify" class="text-xl" />
          </button>

          <!-- 搜索推荐下拉列表 -->
          <Transition name="suggestions">
            <div
              v-if="showSuggestions"
              class="absolute top-full right-0 left-0 z-20 mt-2 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800"
            >
              <div class="max-h-72 overflow-y-auto p-2" role="listbox">
                <div
                  v-for="(suggestion, index) in suggestions"
                  :key="suggestion.text"
                  role="option"
                  :aria-selected="selectedSuggestionIndex === index"
                  :data-suggestion-index="index"
                  class="group/row flex items-center rounded-xl pr-1 transition-colors duration-150"
                  :class="
                    selectedSuggestionIndex === index
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                      : 'text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700/70'
                  "
                  @mouseenter="selectedSuggestionIndex = index"
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center px-3 py-2 text-left focus-visible:outline-none"
                    :tabindex="selectedSuggestionIndex === index ? 0 : -1"
                    @click="handleSearch(suggestion.text)"
                  >
                    <Icon
                      :icon="
                        suggestion.type === 'history'
                          ? 'mdi:history'
                          : 'mdi:trending-up'
                      "
                      class="mr-3 h-5 w-5 shrink-0"
                      :class="
                        suggestion.type === 'history'
                          ? 'text-gray-400'
                          : 'text-orange-400'
                      "
                    />
                    <span class="flex-1 truncate text-[15px]">{{
                      suggestion.text
                    }}</span>
                  </button>
                  <button
                    v-if="suggestion.type === 'history'"
                    type="button"
                    class="shrink-0 rounded-lg p-1.5 text-gray-400 opacity-0 transition hover:bg-red-50 hover:text-red-500 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60 group-hover/row:opacity-100 dark:hover:bg-red-900/30"
                    title="删除历史记录"
                    aria-label="删除这条搜索历史"
                    @click.stop="handleRemoveHistory(suggestion.text)"
                  >
                    <Icon icon="mdi:trash-can" class="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </Transition>
        </div>

        <!-- 常用网站快捷方式 -->
        <div class="mt-8 flex flex-wrap items-center justify-center gap-5">
          <div
            v-for="(site, index) in favoriteSites"
            :key="site.id"
            draggable="true"
            class="group/site flex cursor-pointer flex-col items-center gap-2 transition-all duration-150"
            :class="[
              dragIndex === index ? 'scale-90 opacity-40' : '',
              dragOverIndex === index && dragIndex !== index
                ? '-translate-y-1 scale-110'
                : '',
            ]"
            @dragstart="onDragStart(index)"
            @dragover="(e: DragEvent) => onDragOver(e, index)"
            @dragleave="onDragLeave"
            @drop="onDrop(index)"
            @dragend="onDragEnd"
          >
            <button
              type="button"
              :aria-label="`打开 ${site.name}`"
              class="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-gray-200/60 bg-white/80 shadow-md backdrop-blur-sm transition-all duration-200 group-hover/site:scale-105 group-hover/site:border-gray-300 group-hover/site:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 dark:border-gray-600/60 dark:bg-gray-700/80 dark:group-hover/site:border-gray-500"
              :class="[
                dragOverIndex === index && dragIndex !== index
                  ? 'border-blue-400 ring-2 ring-blue-400 dark:border-blue-500 dark:ring-blue-500'
                  : '',
              ]"
              @click="openSite(site.url)"
            >
              <img
                v-if="
                  isFaviconUrl(site.favicon) &&
                  !failedFavicons.has(site.favicon)
                "
                :src="site.favicon"
                :alt="site.name"
                class="h-6 w-6"
                loading="lazy"
                @error="onFaviconError(site.favicon)"
              />
              <Icon
                v-else
                :icon="site.favicon"
                class="text-xl text-gray-600 dark:text-gray-300"
              />
            </button>
            <button
              type="button"
              class="block w-16 truncate text-center text-xs text-gray-500 transition-colors duration-200 group-hover/site:text-gray-800 focus-visible:outline-none dark:text-gray-400 dark:group-hover/site:text-gray-200"
              :title="site.name"
              @click="openSite(site.url)"
            >
              {{ site.name }}
            </button>
          </div>
          <!-- 添加快捷方式按钮 -->
          <div class="group/add flex flex-col items-center gap-2">
            <button
              type="button"
              aria-label="添加常用网站"
              class="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-dashed border-gray-300/70 bg-white/50 backdrop-blur-sm transition-all duration-200 group-hover/add:border-blue-400 group-hover/add:bg-blue-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 dark:border-gray-600/70 dark:bg-gray-700/50 dark:group-hover/add:border-blue-500 dark:group-hover/add:bg-blue-900/20"
              @click="$emit('openFavoriteSettings')"
            >
              <Icon
                icon="mdi:plus"
                class="text-xl text-gray-400 transition-colors duration-200 group-hover/add:text-blue-500 dark:text-gray-500 dark:group-hover/add:text-blue-400"
              />
            </button>
            <button
              type="button"
              class="block w-16 text-center text-xs text-gray-400 transition-colors duration-200 group-hover/add:text-blue-500 focus-visible:outline-none dark:text-gray-500 dark:group-hover/add:text-blue-400"
              @click="$emit('openFavoriteSettings')"
            >
              添加
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </main>
</template>
<style scoped>
/* 搜索框玻璃效果 */
.search-container input {
  background: linear-gradient(
    135deg,
    rgba(255, 255, 255, 0.95) 0%,
    rgba(255, 255, 255, 0.85) 100%
  );
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.35);
  outline: none;
}

/* 深色模式搜索框 */
.dark .search-container input {
  background: linear-gradient(
    135deg,
    rgba(31, 41, 55, 0.95) 0%,
    rgba(31, 41, 55, 0.85) 100%
  );
  border: 1px solid rgba(75, 85, 99, 0.35);
}

/* 聚焦时给出清晰但克制的边界反馈 */
.search-container input:focus {
  outline: none;
  border-color: rgba(96, 165, 250, 0.7);
  box-shadow:
    0 10px 40px -10px rgba(0, 0, 0, 0.4),
    0 0 0 4px rgba(96, 165, 250, 0.18);
}

.dark .search-container input:focus {
  border-color: rgba(96, 165, 250, 0.55);
  box-shadow:
    0 10px 40px -10px rgba(0, 0, 0, 0.6),
    0 0 0 4px rgba(96, 165, 250, 0.16);
}

/* 搜索栏位置切换动画 */
.search-slide-enter-active,
.search-slide-leave-active {
  transition: opacity 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}

.search-slide-enter-from,
.search-slide-leave-to {
  opacity: 0;
}

/* 搜索推荐下拉列表动画 */
.suggestions-enter-active,
.suggestions-leave-active {
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.suggestions-enter-from {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}

.suggestions-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}

.suggestions-enter-to,
.suggestions-leave-from {
  opacity: 1;
  transform: translateY(0) scale(1);
}
</style>
