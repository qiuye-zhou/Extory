/**
 * 校验 URL 协议安全性
 * 用于背景图片等场景，允许 http/https/data/blob 协议
 */
export const isValidImageUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url)
    return ['http:', 'https:', 'data:', 'blob:'].includes(parsed.protocol)
  } catch {
    return false
  }
}

/**
 * 校验 URL 是否为有效的 http/https 链接
 * 用于网站链接等场景，仅允许 http/https 协议
 */
export const isValidHttpUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}
