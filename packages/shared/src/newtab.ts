/**
 * 自定义新标签页开关的读写封装
 *
 * 存储键与 background 脚本中使用的键保持一致：
 * - newtab:enabled  布尔值，缺省视为 true（开启）
 *
 * background（原生未打包脚本）无法引用本模块，需使用相同字面量键名。
 */

import webExtensionPolyfill from 'webextension-polyfill'

const browser = webExtensionPolyfill

export const NEWTAB_ENABLED_KEY = 'newtab:enabled'

/** 读取是否启用自定义新标签页（默认开启） */
export async function getNewtabEnabled(): Promise<boolean> {
  const stored = await browser.storage.local.get(NEWTAB_ENABLED_KEY)
  return stored[NEWTAB_ENABLED_KEY] !== false
}

/** 保存是否启用自定义新标签页 */
export async function setNewtabEnabled(enabled: boolean): Promise<void> {
  await browser.storage.local.set({ [NEWTAB_ENABLED_KEY]: enabled })
}
