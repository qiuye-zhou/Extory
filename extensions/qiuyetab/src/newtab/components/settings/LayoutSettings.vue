<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { getNewtabEnabled, setNewtabEnabled } from '@extory/shared'
import { useSettingsStore } from '../../store/modules/settings'
import { storeToRefs } from 'pinia'

const settingsStore = useSettingsStore()
const { showTimeDisplay, searchBarPositionY } = storeToRefs(settingsStore)

// 新标签页接管开关
const newtabEnabled = ref(true)
const newtabSaving = ref(false)

onMounted(async () => {
  try {
    newtabEnabled.value = await getNewtabEnabled()
  } catch (err) {
    console.error('读取新标签页开关失败:', err)
  }
})

const toggleNewtab = async () => {
  if (newtabSaving.value) return
  newtabSaving.value = true
  const next = !newtabEnabled.value
  try {
    await setNewtabEnabled(next)
    newtabEnabled.value = next
  } catch (err) {
    console.error('保存新标签页开关失败:', err)
  } finally {
    newtabSaving.value = false
  }
}

// 更新时间显示设置
const updateTimeDisplay = async (value: boolean) => {
  await settingsStore.setDisplayOptions({ showTimeDisplay: value })
}

// 更新搜索栏Y轴位置设置
const updateSearchBarPositionY = async (positionY: number) => {
  await settingsStore.setSearchBarPositionY(positionY)
}

// 实时更新位置（不保存到存储）
const updatePositionPreview = (positionY: number) => {
  settingsStore.updateSearchBarPositionY(positionY)
}
</script>

<template>
  <div class="space-y-8">
    <!-- 页面标题 -->
    <div>
      <h3 class="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">
        布局设置
      </h3>
      <p class="text-sm text-gray-600 dark:text-gray-400">
        自定义新标签页的布局和显示选项
      </p>
    </div>

    <!-- 显示设置 -->
    <div class="space-y-6">
      <!-- 新标签页开关 -->
      <div
        class="bg-white dark:bg-gray-900/40 rounded-lg border border-gray-200 dark:border-gray-800 p-6"
      >
        <h4
          class="text-base font-medium text-gray-800 dark:text-gray-200 mb-4 flex items-center"
        >
          <Icon icon="mdi:tab-plus" class="text-lg mr-2 text-gray-400" />
          新标签页
        </h4>

        <div class="flex items-center justify-between gap-4">
          <div class="flex-1">
            <label class="text-sm font-medium text-gray-700 dark:text-gray-300"
              >启用自定义新标签页</label
            >
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">
              关闭后新建标签页将使用浏览器默认页面，可在扩展弹窗中重新开启
            </p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="newtabEnabled"
            aria-label="启用自定义新标签页"
            :disabled="newtabSaving"
            @click="toggleNewtab"
            :class="[
              'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ease-in-out focus:ring-2 focus:ring-gray-900/70 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:focus:ring-gray-100/70',
              newtabEnabled
                ? 'bg-gray-900 dark:bg-gray-100'
                : 'bg-gray-200 dark:bg-gray-700',
            ]"
          >
            <span
              :class="[
                'inline-block h-4 w-4 transform rounded-full bg-white transition duration-200 ease-in-out dark:bg-gray-900',
                newtabEnabled ? 'translate-x-6' : 'translate-x-1',
              ]"
            />
          </button>
        </div>
      </div>

      <div
        class="bg-white dark:bg-gray-900/40 rounded-lg border border-gray-200 dark:border-gray-800 p-6"
      >
        <h4
          class="text-base font-medium text-gray-800 dark:text-gray-200 mb-4 flex items-center"
        >
          <Icon icon="mdi:eye" class="text-lg mr-2 text-gray-400" />
          显示选项
        </h4>

        <div class="space-y-4">
          <!-- 时间显示开关 -->
          <div class="flex items-center justify-between">
            <div class="flex-1">
              <label
                class="text-sm font-medium text-gray-700 dark:text-gray-300"
                >显示时间</label
              >
              <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">
                显示当前时间和日期信息
              </p>
            </div>
            <button
              @click="updateTimeDisplay(!showTimeDisplay)"
              :class="[
                'relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 ease-in-out focus:ring-2 focus:ring-gray-900/70 focus:ring-offset-2 focus:outline-none dark:focus:ring-gray-100/70',
                showTimeDisplay
                  ? 'bg-gray-900 dark:bg-gray-100'
                  : 'bg-gray-200 dark:bg-gray-700',
              ]"
            >
              <span
                :class="[
                  'inline-block h-4 w-4 transform rounded-full bg-white transition duration-200 ease-in-out dark:bg-gray-900',
                  showTimeDisplay ? 'translate-x-6' : 'translate-x-1',
                ]"
              />
            </button>
          </div>
        </div>
      </div>

      <!-- 搜索栏位置设置 -->
      <div
        class="bg-white dark:bg-gray-900/40 rounded-lg border border-gray-200 dark:border-gray-800 p-6"
      >
        <h4
          class="text-base font-medium text-gray-800 dark:text-gray-200 mb-4 flex items-center"
        >
          <Icon icon="mdi:layout" class="text-lg mr-2 text-gray-400" />
          搜索栏位置
        </h4>

        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <div class="flex-1">
              <label
                class="text-sm font-medium text-gray-700 dark:text-gray-300"
                >垂直位置</label
              >
              <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">
                调整搜索栏在页面中的垂直位置 ({{ searchBarPositionY }}%)
              </p>
            </div>
          </div>

          <!-- 位置滑块 -->
          <div class="mt-4">
            <div class="relative">
              <!-- 滑块轨道 -->
              <div
                class="h-2 bg-gray-200 dark:bg-gray-800 rounded-full relative"
              >
                <!-- 滑块进度 -->
                <div
                  class="absolute top-0 h-2 bg-gray-900 dark:bg-gray-100 rounded-full transition-all duration-200"
                  :style="{ width: `${searchBarPositionY}%` }"
                ></div>

                <!-- 滑块控制点 -->
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  :value="searchBarPositionY"
                  @input="
                    updatePositionPreview(
                      Number(($event.target as HTMLInputElement).value),
                    )
                  "
                  @change="
                    updateSearchBarPositionY(
                      Number(($event.target as HTMLInputElement).value),
                    )
                  "
                  class="absolute top-0 w-full h-2 bg-transparent cursor-pointer appearance-none slider"
                />
              </div>

              <!-- 位置标签 -->
              <div
                class="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-2"
              >
                <span>顶部 (0%)</span>
                <span>底部 (100%)</span>
              </div>
            </div>
          </div>

          <!-- 快速位置按钮 -->
          <div class="grid grid-cols-3 gap-2 mt-4">
            <button
              @click="updateSearchBarPositionY(10)"
              :class="[
                'px-3 py-2 text-xs rounded-lg border transition-all duration-200',
                searchBarPositionY <= 15
                  ? 'border-gray-900 bg-gray-50 dark:border-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                  : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-400 hover:border-gray-400 dark:hover:border-gray-600',
              ]"
            >
              顶部
            </button>
            <button
              @click="updateSearchBarPositionY(50)"
              :class="[
                'px-3 py-2 text-xs rounded-lg border transition-all duration-200',
                searchBarPositionY >= 45 && searchBarPositionY <= 55
                  ? 'border-gray-900 bg-gray-50 dark:border-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                  : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-400 hover:border-gray-400 dark:hover:border-gray-600',
              ]"
            >
              居中
            </button>
            <button
              @click="updateSearchBarPositionY(90)"
              :class="[
                'px-3 py-2 text-xs rounded-lg border transition-all duration-200',
                searchBarPositionY >= 85
                  ? 'border-gray-900 bg-gray-50 dark:border-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                  : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-400 hover:border-gray-400 dark:hover:border-gray-600',
              ]"
            >
              底部
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
