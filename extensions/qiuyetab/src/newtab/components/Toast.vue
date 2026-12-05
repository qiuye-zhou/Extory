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
  <div class="fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm pointer-events-none">
    <TransitionGroup name="toast">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="pointer-events-auto px-4 py-3 rounded-lg shadow-lg border text-sm font-medium
               backdrop-blur-md transition-all duration-300 ease-out"
        :class="{
          'bg-green-100/90 dark:bg-green-900/80 border-green-300 dark:border-green-700 text-green-800 dark:text-green-200':
            toast.type === 'success',
          'bg-red-100/90 dark:bg-red-900/80 border-red-300 dark:border-red-700 text-red-800 dark:text-red-200':
            toast.type === 'error',
          'bg-yellow-100/90 dark:bg-yellow-900/80 border-yellow-300 dark:border-yellow-700 text-yellow-800 dark:text-yellow-200':
            toast.type === 'warning',
          'bg-blue-100/90 dark:bg-blue-900/80 border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200':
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
