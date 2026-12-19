<script setup lang="ts">
import {
  ref,
  computed,
  onMounted,
  onUnmounted,
  watch,
  defineAsyncComponent,
} from 'vue'

import TabBar from './components/TabBar.vue'
import ThemeToggle from '@extory/shared/ui/ThemeToggle.vue'
import logoMark from '@/assets/logo-mark.png'
import { useTheme } from '@extory/shared/theme'

const { initTheme, disposeTheme } = useTheme()

// 各功能标签页（懒加载）；codec 标记使用 CodecPanel 的标签，底栏才显示对应快捷键
const tabs = [
  {
    id: 'base64',
    label: 'Base64',
    codec: true,
    component: defineAsyncComponent(
      () => import('./components/tabs/Base64Tab.vue'),
    ),
  },
  {
    id: 'url',
    label: 'URL',
    codec: true,
    component: defineAsyncComponent(
      () => import('./components/tabs/UrlTab.vue'),
    ),
  },
  {
    id: 'unicode',
    label: 'Unicode',
    codec: true,
    component: defineAsyncComponent(
      () => import('./components/tabs/UnicodeTab.vue'),
    ),
  },
  {
    id: 'html',
    label: 'HTML 实体',
    codec: true,
    component: defineAsyncComponent(
      () => import('./components/tabs/HtmlEntityTab.vue'),
    ),
  },
  {
    id: 'hex',
    label: 'Hex',
    codec: true,
    component: defineAsyncComponent(
      () => import('./components/tabs/HexTab.vue'),
    ),
  },
  {
    id: 'jwt',
    label: 'JWT 解析',
    component: defineAsyncComponent(
      () => import('./components/tabs/JwtTab.vue'),
    ),
  },
  {
    id: 'time',
    label: '时间戳',
    component: defineAsyncComponent(
      () => import('./components/tabs/TimeTab.vue'),
    ),
  },
  {
    id: 'hash',
    label: 'Hash 加密',
    component: defineAsyncComponent(
      () => import('./components/tabs/HashTab.vue'),
    ),
  },
  {
    id: 'radix',
    label: '进制转换',
    component: defineAsyncComponent(
      () => import('./components/tabs/RadixTab.vue'),
    ),
  },
]

// 当前激活的标签
const savedTab = (() => {
  try {
    return localStorage.getItem('codetool:tab') || 'base64'
  } catch {
    return 'base64'
  }
})()
const activeId = ref(tabs.some((t) => t.id === savedTab) ? savedTab : 'base64')

const tabItems = computed(() => tabs.map(({ id, label }) => ({ id, label })))

const current = computed(
  () => tabs.find((t) => t.id === activeId.value) ?? tabs[0]!,
)

function selectTab(id: string) {
  activeId.value = id
}

watch(activeId, (val) => {
  try {
    localStorage.setItem('codetool:tab', val)
  } catch {
    // 隐私模式等场景下 localStorage 不可写，忽略即可
  }
})

onMounted(() => {
  initTheme()
  window.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  disposeTheme()
  window.removeEventListener('keydown', onKeydown)
})

// 全局快捷键：Alt+1..9 切换标签
function onKeydown(e: KeyboardEvent) {
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    const idx = parseInt(e.key, 10)
    if (idx >= 1 && idx <= tabs.length) {
      e.preventDefault()
      const targetTab = tabs[idx - 1]!
      selectTab(targetTab.id)
      return
    }
  }
}
</script>

<template>
  <div
    class="flex h-full flex-col bg-gray-50 text-gray-900 dark:bg-gray-900 dark:text-gray-100"
  >
    <!-- 顶栏 -->
    <header
      class="flex h-14 shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex items-center gap-2.5">
        <img :src="logoMark" alt="CodeTool" class="h-8 w-8 shrink-0" />
        <div class="flex flex-col leading-none">
          <span class="text-sm font-semibold tracking-tight">CodeTool</span>
          <span class="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
            编码工具面板
          </span>
        </div>
      </div>
      <div class="flex-1" />
      <ThemeToggle />
    </header>

    <!-- 标签栏 -->
    <TabBar :tabs="tabItems" :active-id="activeId" @select="selectTab" />

    <!-- 内容区 -->
    <main class="min-h-0 flex-1 overflow-hidden">
      <Transition name="fade" mode="out-in">
        <component :is="current.component" :key="current.id" />
      </Transition>
    </main>

    <!-- 底栏快捷键提示 -->
    <footer
      class="flex h-7 shrink-0 items-center gap-3 overflow-x-auto border-t border-gray-200 bg-white px-3 text-[11px] text-gray-400 whitespace-nowrap dark:border-gray-800 dark:bg-gray-900 dark:text-gray-500"
    >
      <span><kbd>Alt+1~9</kbd> 切换标签</span>
      <template v-if="current.codec">
        <span class="hidden md:inline">
          <kbd>Ctrl+Enter</kbd> 编码 · <kbd>Ctrl+Shift+Enter</kbd> 解码
        </span>
        <span class="hidden md:inline">
          <kbd>Ctrl+Shift+S</kbd> 交换 · <kbd>Ctrl+Shift+C</kbd> 复制 ·
          <kbd>Ctrl+Shift+L</kbd> 清空
        </span>
      </template>
      <span class="ml-auto text-gray-500 dark:text-gray-400">
        {{ current.label }}
      </span>
    </footer>
  </div>
</template>

<style scoped>
kbd {
  display: inline-block;
  padding: 0 4px;
  border-radius: 4px;
  border: 1px solid #e5e7eb;
  background: #f9fafb;
  color: #4b5563;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  line-height: 16px;
}

.dark kbd {
  border-color: #1f2937;
  background: #111827;
  color: #d1d5db;
}
</style>
