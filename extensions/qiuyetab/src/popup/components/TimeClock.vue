<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

// 响应式数据
const currentTime = ref('')
const currentDate = ref('')

let timeInterval: ReturnType<typeof setInterval> | undefined

// 时间更新
const updateTime = () => {
  const now = new Date()
  currentTime.value = now.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  })
  currentDate.value = now.toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  })
}

onMounted(() => {
  updateTime()
  // 只显示时分，每 10 秒校准一次即可
  timeInterval = setInterval(updateTime, 10_000)
})

onUnmounted(() => {
  if (timeInterval) clearInterval(timeInterval)
})
</script>

<template>
  <div class="shrink-0 text-right">
    <div
      class="text-2xl font-bold tracking-tight text-gray-700 tabular-nums dark:text-gray-200"
    >
      {{ currentTime }}
    </div>
    <p class="text-xs text-gray-500 dark:text-gray-400">{{ currentDate }}</p>
  </div>
</template>
