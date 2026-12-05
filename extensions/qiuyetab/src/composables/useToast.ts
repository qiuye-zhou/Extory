import { ref, readonly } from 'vue'

export interface ToastItem {
  id: number
  message: string
  type: 'success' | 'error' | 'warning' | 'info'
}

// 全局响应式状态
const toasts = ref<ToastItem[]>([])
let nextId = 0

/**
 * 显示通知提示
 * @param message 提示内容
 * @param type 通知类型
 * @param duration 显示时长（毫秒）
 */
export function showToast(
  message: string,
  type: ToastItem['type'] = 'info',
  duration = 3000,
) {
  const id = ++nextId
  toasts.value.push({ id, message, type })

  setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }, duration)
}

/**
 * 显示成功通知
 */
export function showSuccess(message: string, duration?: number) {
  showToast(message, 'success', duration)
}

/**
 * 显示错误通知
 */
export function showError(message: string, duration?: number) {
  showToast(message, 'error', duration)
}

/**
 * 显示警告通知
 */
export function showWarning(message: string, duration?: number) {
  showToast(message, 'warning', duration)
}

/**
 * 显示信息通知
 */
export function showInfo(message: string, duration?: number) {
  showToast(message, 'info', duration)
}

/**
 * 移除指定通知
 */
export function removeToast(id: number) {
  toasts.value = toasts.value.filter((t) => t.id !== id)
}

/**
 * 清空所有通知
 */
export function clearToasts() {
  toasts.value = []
}

/**
 * 获取所有通知（只读，用于 Toast 组件渲染）
 */
export function useToasts() {
  return readonly(toasts)
}
