<script setup lang="ts">
import { ref } from 'vue'
import webExtensionPolyfill from 'webextension-polyfill'

import BottomOperation from '@qiuyetab/popup/components/BottomOperation.vue'
import HeadArea from '@qiuyetab/popup/components/HeadArea.vue'

// 使用 browser API
const browser = webExtensionPolyfill

const tip = ref('')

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
      <p v-if="tip" class="mt-2 text-xs text-red-500">{{ tip }}</p>
    </div>

    <!-- 底部收藏网站（qiuyetab） -->
    <BottomOperation @open-site="openSite" />
  </div>
</template>
