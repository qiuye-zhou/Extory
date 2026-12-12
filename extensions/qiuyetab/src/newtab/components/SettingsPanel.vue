<script setup lang="ts">
import {
  computed,
  ref,
  watch,
  onMounted,
  onUnmounted,
  defineAsyncComponent,
} from 'vue'
import { Icon } from '@iconify/vue'

// 懒加载设置子组件，减少初始 bundle 大小
const SearchSettings = defineAsyncComponent(
  () => import('./settings/SearchSettings.vue'),
)
const AppearanceSettings = defineAsyncComponent(
  () => import('./settings/AppearanceSettings.vue'),
)
const LayoutSettings = defineAsyncComponent(
  () => import('./settings/LayoutSettings.vue'),
)
const FavoriteSitesSettings = defineAsyncComponent(
  () => import('./settings/FavoriteSitesSettings.vue'),
)
const QuickActionsSettings = defineAsyncComponent(
  () => import('./settings/QuickActionsSettings.vue'),
)
const TabsManagementSettings = defineAsyncComponent(
  () => import('./settings/TabsManagementSettings.vue'),
)

interface Props {
  isOpen: boolean
  defaultPage?: string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  close: []
}>()

// 设置菜单项
const menuItems = [
  { id: 'search', name: '搜索引擎', icon: 'mdi:magnify', com: SearchSettings },
  {
    id: 'appearance',
    name: '外观',
    icon: 'mdi:palette',
    com: AppearanceSettings,
  },
  { id: 'layout', name: '布局', icon: 'mdi:view-grid', com: LayoutSettings },
  {
    id: 'favorites',
    name: '常用网站',
    icon: 'mdi:bookmark-outline',
    com: FavoriteSitesSettings,
  },
  {
    id: 'quick-actions',
    name: '快捷操作',
    icon: 'mdi:lightning-bolt',
    com: QuickActionsSettings,
  },
  {
    id: 'tabs',
    name: '标签页',
    icon: 'mdi:tab',
    com: TabsManagementSettings,
  },
]

// 当前选中的设置页面
const currentPage = ref('search')

const currentComponent = computed(
  () => menuItems.find((item) => item.id === currentPage.value)?.com,
)

const handleClose = () => {
  emit('close')
}

const handlePanelClick = (e: Event) => {
  e.stopPropagation()
}

// 切换设置页面
const switchPage = (pageId: string) => {
  currentPage.value = pageId
}

watch(
  () => props.defaultPage,
  (page) => {
    if (page && props.isOpen) currentPage.value = page
  },
)

// 面板从关闭变为打开时，重置页面为 defaultPage 或默认值
watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      currentPage.value = props.defaultPage || 'search'
    }
  },
)

// Escape 键关闭设置面板
const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && props.isOpen) {
    handleClose()
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <Transition
    enter-active-class="transition-opacity duration-300"
    enter-from-class="opacity-0"
    enter-to-class="opacity-100"
    leave-active-class="transition-opacity duration-300"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="isOpen"
      @click="handleClose"
      class="fixed inset-0 bg-black/20 z-40"
    ></div>
  </Transition>

  <Transition
    enter-active-class="transition-transform duration-300 ease-out"
    enter-from-class="translate-x-full"
    enter-to-class="translate-x-0"
    leave-active-class="transition-transform duration-300 ease-in"
    leave-from-class="translate-x-0"
    leave-to-class="translate-x-full"
  >
    <div
      v-if="isOpen"
      @click="handlePanelClick"
      role="dialog"
      aria-modal="true"
      aria-label="设置"
      class="fixed top-0 right-0 z-50 flex h-full w-full max-w-full border-l border-gray-200 bg-white sm:w-[600px] dark:border-gray-800 dark:bg-gray-900"
    >
      <!-- 左侧菜单 -->
      <div
        class="flex w-40 shrink-0 flex-col border-r border-gray-100 bg-gray-50 sm:w-48 dark:border-gray-800 dark:bg-gray-950/40"
      >
        <div class="border-b border-gray-100 p-4 dark:border-gray-800">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">
              设置
            </h2>
            <button
              type="button"
              aria-label="关闭设置"
              class="cursor-pointer rounded-lg p-1.5 transition-colors duration-200 hover:bg-gray-200 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:hover:bg-gray-800 dark:focus-visible:ring-gray-100/70"
              @click="handleClose"
            >
              <Icon
                icon="mdi:close"
                class="text-lg text-gray-500 dark:text-gray-400"
              />
            </button>
          </div>
        </div>

        <nav class="flex-1 overflow-y-auto p-2">
          <ul class="space-y-1">
            <li v-for="item in menuItems" :key="item.id">
              <button
                type="button"
                @click="switchPage(item.id)"
                class="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
                :class="
                  currentPage === item.id
                    ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                    : 'text-gray-600 hover:bg-gray-200/70 dark:text-gray-400 dark:hover:bg-gray-800'
                "
              >
                <Icon :icon="item.icon" class="shrink-0 text-lg" />
                <span class="truncate text-sm font-medium">{{
                  item.name
                }}</span>
              </button>
            </li>
          </ul>
        </nav>
      </div>

      <!-- 右侧内容区域 -->
      <div class="min-w-0 flex-1 overflow-y-auto">
        <div class="p-5 sm:p-6">
          <component :is="currentComponent" />
        </div>
      </div>
    </div>
  </Transition>
</template>
