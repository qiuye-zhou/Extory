<script setup lang="ts">
import webExtensionPolyfill from 'webextension-polyfill'

import BottomOperation from './components/BottomOperation.vue'
import HeadArea from './components/HeadArea.vue'

// 使用 browser API
const browser = webExtensionPolyfill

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
  <div
    class="w-80 bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900"
  >
    <!-- 头部区域 -->
    <HeadArea />

    <!-- 底部操作 -->
    <BottomOperation @open-site="openSite" />
  </div>
</template>
