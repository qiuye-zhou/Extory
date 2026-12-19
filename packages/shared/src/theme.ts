import { ref } from 'vue'
import webExtensionPolyfill from 'webextension-polyfill'

const browser = webExtensionPolyfill

export type ThemeMode = 'light' | 'dark' | 'auto'

// 存储键与 qiuyetab 保持一致，合并版扩展中共享同一份主题状态
const THEME_STORAGE_KEY = 'theme'
const THEME_MODES: ThemeMode[] = ['light', 'dark', 'auto']

// 模块级单例：同一页面内多个组件共享同一份主题状态
const theme = ref<ThemeMode>('light')
const isDarkMode = ref(false)

// 系统主题变化监听器清理函数（auto 模式使用）
let mediaQueryCleanup: (() => void) | null = null
let initPromise: Promise<void> | null = null

// 应用主题：与 qiuyetab 一致，把 dark 类挂到 documentElement 上
const applyTheme = () => {
  const root = document.documentElement

  // 先清理之前的系统主题监听器
  if (mediaQueryCleanup) {
    mediaQueryCleanup()
    mediaQueryCleanup = null
  }

  if (theme.value === 'auto') {
    isDarkMode.value = window.matchMedia('(prefers-color-scheme: dark)').matches
  } else {
    isDarkMode.value = theme.value === 'dark'
  }

  root.classList.toggle('dark', isDarkMode.value)

  // 监听系统主题变化（仅在自动模式下）
  if (theme.value === 'auto') {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (e: MediaQueryListEvent) => {
      isDarkMode.value = e.matches
      root.classList.toggle('dark', e.matches)
    }
    mediaQuery.addEventListener('change', handleChange)
    mediaQueryCleanup = () =>
      mediaQuery.removeEventListener('change', handleChange)
  }
}

// 初始化主题：从存储中读取（key 与 qiuyetab 一致）
const initTheme = async () => {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const result = await browser.storage.local.get(THEME_STORAGE_KEY)
        const stored = result[THEME_STORAGE_KEY]
        if (
          typeof stored === 'string' &&
          THEME_MODES.includes(stored as ThemeMode)
        ) {
          theme.value = stored as ThemeMode
        }
      } catch (error) {
        console.error('初始化主题失败:', error)
      }
      applyTheme()
    })()
  }
  return initPromise
}

// 设置主题并持久化
const setTheme = async (newTheme: ThemeMode) => {
  theme.value = newTheme

  try {
    await browser.storage.local.set({ [THEME_STORAGE_KEY]: newTheme })
  } catch (error) {
    console.error('保存主题设置失败:', error)
  }

  applyTheme()
}

// 循环切换主题：浅色 → 深色 → 跟随系统 → 浅色
const cycleTheme = async () => {
  const index = THEME_MODES.indexOf(theme.value)
  const next = THEME_MODES[(index + 1) % THEME_MODES.length]
  if (next) await setTheme(next)
}

// 清理系统主题监听器（组件卸载时调用）
const disposeTheme = () => {
  if (mediaQueryCleanup) {
    mediaQueryCleanup()
    mediaQueryCleanup = null
  }
}

export function useTheme() {
  return { theme, isDarkMode, initTheme, setTheme, cycleTheme, disposeTheme }
}
