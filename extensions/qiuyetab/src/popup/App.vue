<script setup lang="ts">
import { onMounted, ref } from 'vue'
import webExtensionPolyfill from 'webextension-polyfill'
import { getNewtabEnabled, setNewtabEnabled } from '@extory/shared'

import BottomOperation from './components/BottomOperation.vue'
import HeadArea from './components/HeadArea.vue'

// 使用 browser API
const browser = webExtensionPolyfill

// 自定义新标签页开关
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

// 校验 URL 协议安全性
const isOpenableUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

// 打开网站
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
</script>

<template>
  <div class="w-80 bg-white dark:bg-gray-900">
    <!-- 头部区域 -->
    <HeadArea />

    <!-- 新标签页开关 -->
    <div class="border-b border-gray-200 p-4 dark:border-gray-800">
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="text-xs font-medium text-gray-700 dark:text-gray-200">
            自定义新标签页
          </p>
          <p class="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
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
    </div>

    <!-- 底部操作 -->
    <BottomOperation @open-site="openSite" />
  </div>
</template>
