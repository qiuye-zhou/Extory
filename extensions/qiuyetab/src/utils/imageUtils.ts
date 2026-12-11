import webExtensionPolyfill from 'webextension-polyfill'

const browser = webExtensionPolyfill

// chrome.storage.local 配额常量（Chrome 为 10MB）
const STORAGE_QUOTA_BYTES = 10 * 1024 * 1024

/**
 * 压缩图片
 * @param file 原始图片文件
 * @param maxWidth 最大宽度
 * @param maxHeight 最大高度
 * @param quality 压缩质量 (0-1)
 * @returns 压缩后的base64字符串
 */
export const compressImage = (
  file: File,
  maxWidth: number = 1920,
  maxHeight: number = 1080,
  quality: number = 0.8,
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)
    let settled = false
    // 先声明超时句柄，cleanup 会在 settle 时读取它
    let timeoutId: ReturnType<typeof setTimeout> | undefined = undefined

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl)
      if (timeoutId !== undefined) clearTimeout(timeoutId)
      // 释放 canvas 的 GPU 内存
      canvas.width = 0
      canvas.height = 0
    }

    const settle = <T>(fn: (val: T) => void, val: T) => {
      if (settled) return
      settled = true
      cleanup()
      fn(val)
    }

    img.onload = () => {
      if (!ctx) {
        settle(reject, new Error('Canvas 上下文创建失败'))
        return
      }

      let { width, height } = img

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height)
        width *= ratio
        height *= ratio
      }

      canvas.width = width
      canvas.height = height

      ctx.drawImage(img, 0, 0, width, height)

      const compressedBase64 = canvas.toDataURL('image/jpeg', quality)
      settle(resolve, compressedBase64)
    }

    img.onerror = () => {
      settle(reject, new Error('图片加载失败'))
    }

    // 超时保护：30秒后清理资源，防止内存泄漏
    timeoutId = setTimeout(() => {
      img.src = ''
      settle(reject, new Error('图片压缩超时'))
    }, 30000)

    img.src = objectUrl
  })
}

/**
 * 估算base64字符串的字节大小
 * @param base64 base64字符串
 * @returns 字节大小
 */
export const estimateBase64Size = (base64: string): number => {
  const base64Data = base64.split(',')[1]
  if (!base64Data) return 0
  // 减去填充字符（=）的数量来得到精确的字节数
  const padding = (base64Data.match(/=+$/) || [''])[0].length
  return Math.floor(base64Data.length * 0.75) - padding
}

/**
 * 检查存储空间是否足够
 * @param requiredBytes 需要的字节数
 * @returns Promise<boolean> 是否有足够空间
 */
export const checkStorageSpace = async (
  requiredBytes: number,
): Promise<boolean> => {
  try {
    if (!browser?.storage?.local?.getBytesInUse) {
      return true
    }

    const currentUsage = await browser.storage.local.getBytesInUse()

    return currentUsage + requiredBytes <= STORAGE_QUOTA_BYTES
  } catch (error) {
    console.error('检查存储空间失败:', error)
    return false
  }
}

/**
 * 获取当前存储使用量信息
 * @returns Promise<{used: number, total: number, percentage: number}>
 */
export const getStorageInfo = async (): Promise<{
  used: number
  total: number
  percentage: number
}> => {
  try {
    if (!browser?.storage?.local?.getBytesInUse) {
      return { used: 0, total: STORAGE_QUOTA_BYTES, percentage: 0 }
    }

    const used = await browser.storage.local.getBytesInUse()
    const percentage = Math.round((used / STORAGE_QUOTA_BYTES) * 100)

    return { used, total: STORAGE_QUOTA_BYTES, percentage }
  } catch (error) {
    console.error('获取存储信息失败:', error)
    return { used: 0, total: STORAGE_QUOTA_BYTES, percentage: 0 }
  }
}

/**
 * 格式化字节大小为可读格式
 * @param bytes 字节数
 * @returns 格式化后的字符串
 */
export const formatBytes = (bytes: number): string => {
  if (bytes <= 0) return '0 B'

  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(k)),
    sizes.length - 1,
  )

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}
