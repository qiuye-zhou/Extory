<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useToasts, removeToast } from '@/composables/useToast'

const toasts = useToasts()

// 监听 ESC 关闭最近的通知
const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && toasts.value.length > 0) {
    const lastToast = toasts.value[toasts.value.length - 1]
    removeToast(lastToast.id)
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
  <div
    class="fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm pointer-events-none"
  >
    <TransitionGroup name="toast">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="pointer-events-auto px-4 py-3 rounded-lg border text-sm font-medium transition-all duration-300 ease-out"
        :class="{
          'bg-green-50 dark:bg-green-950/60 border-green-200 dark:border-green-900 text-green-800 dark:text-green-300':
            toast.type === 'success',
          'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300':
            toast.type === 'error',
          'bg-yellow-50 dark:bg-yellow-950/60 border-yellow-200 dark:border-yellow-900 text-yellow-800 dark:text-yellow-300':
            toast.type === 'warning',
          'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-800 dark:text-gray-200':
            toast.type === 'info',
        }"
      >
        {{ toast.message }}
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-enter-active {
  transition: all 0.3s ease;
}
.toast-leave-active {
  transition: all 0.2s ease;
}
.toast-enter-from {
  opacity: 0;
  transform: translateX(100%);
}
.toast-leave-to {
  opacity: 0;
  transform: translateX(100%);
}
</style>
