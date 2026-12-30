/**
 * 桌宠（deskpet）配置读写封装
 *
 * 存储键（chrome.storage.local）：
 * - deskpet:enabled       布尔值，缺省 false（默认关闭）
 * - deskpet:settings      外观 / 行为 / 站点范围设置
 * - deskpet:position      桌宠位置（距视口右下角像素）
 * - deskpet:ai            OpenAI 兼容的对话接口配置
 *
 * background 与 content script 为原生未打包脚本，无法引用本模块，
 * 需使用相同字面量键名与结构。
 */

import webExtensionPolyfill from 'webextension-polyfill'

const browser = webExtensionPolyfill

export const DESKPET_ENABLED_KEY = 'deskpet:enabled'
export const DESKPET_SETTINGS_KEY = 'deskpet:settings'
export const DESKPET_POSITION_KEY = 'deskpet:position'
export const DESKPET_AI_KEY = 'deskpet:ai'

export type DeskpetSiteMode = 'all' | 'allow' | 'block'

export const DEFAULT_DESKPET_NAME = 'Live2D 桌宠'
export const DEFAULT_DESKPET_LIVE2D_MODEL = 'hiyori'

/** 桌宠显示尺寸（像素）范围与默认值 */
export const DESKPET_MIN_SIZE_PX = 48
export const DESKPET_MAX_SIZE_PX = 512
export const DESKPET_DEFAULT_SIZE_PX = 144

export interface DeskpetSettings {
  /** 自定义桌宠名称，留空时使用 DEFAULT_DESKPET_NAME */
  name: string
  /** Live2D 模型 ID（对应 assets/live2d/models/models.json 中的条目） */
  live2dModel: string
  /** 桌宠显示高度（像素） */
  sizePx: number
  opacity: number
  allowDrag: boolean
  allowIdle: boolean
  allowBubble: boolean
  hideOnCapture: boolean
  siteMode: DeskpetSiteMode
  sites: string[]
}

export interface DeskpetPosition {
  right: number
  bottom: number
}

export interface DeskpetAiConfig {
  baseUrl: string
  apiKey: string
  model: string
  systemPrompt: string
}

export const DEFAULT_DESKPET_SETTINGS: DeskpetSettings = {
  name: '',
  live2dModel: DEFAULT_DESKPET_LIVE2D_MODEL,
  sizePx: DESKPET_DEFAULT_SIZE_PX,
  opacity: 1,
  allowDrag: true,
  allowIdle: true,
  allowBubble: true,
  hideOnCapture: true,
  siteMode: 'all',
  sites: [],
}

export const DEFAULT_DESKPET_POSITION: DeskpetPosition = {
  right: 24,
  bottom: 24,
}

export const DEFAULT_SYSTEM_PROMPT =
  '你是「大飞鱼」，一只住在浏览器里的蓝色鲸鱼女仆桌宠。请用简短、可爱、友善的中文回复用户，保持轻松的语气，不要输出过长的内容。'

export const DEFAULT_DESKPET_AI_CONFIG: DeskpetAiConfig = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
}

/** 旧版尺寸档位到像素的映射，用于迁移历史设置 */
const LEGACY_SIZE_PX: Record<string, number> = {
  sm: 96,
  md: 144,
  lg: 208,
  xl: 288,
  xxl: 384,
}

function clampSizePx(value: unknown, fallback: number): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.round(
    Math.max(DESKPET_MIN_SIZE_PX, Math.min(DESKPET_MAX_SIZE_PX, num)),
  )
}

function normalizeSites(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const value = item.trim().toLowerCase()
    if (!value || seen.has(value)) continue
    seen.add(value)
    out.push(value)
  }
  return out
}

function normalizeName(raw: unknown): string {
  const source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  if (typeof source.name === 'string' && source.name.trim()) {
    return source.name.trim().slice(0, 20)
  }
  // 兼容旧版 variantNames.live2d
  const legacy = source.variantNames
  if (legacy && typeof legacy === 'object') {
    const live2d = (legacy as Record<string, unknown>).live2d
    if (typeof live2d === 'string' && live2d.trim()) {
      return live2d.trim().slice(0, 20)
    }
  }
  return ''
}

export function normalizeDeskpetSettings(raw: unknown): DeskpetSettings {
  const source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const sizePx = clampSizePx(
    source.sizePx,
    typeof source.size === 'string' && source.size in LEGACY_SIZE_PX
      ? LEGACY_SIZE_PX[source.size]
      : DESKPET_DEFAULT_SIZE_PX,
  )
  const siteMode: DeskpetSiteMode =
    source.siteMode === 'allow' || source.siteMode === 'block'
      ? source.siteMode
      : 'all'
  const opacityRaw = Number(source.opacity)
  const opacity = Number.isFinite(opacityRaw)
    ? Math.max(0.3, Math.min(1, opacityRaw))
    : DEFAULT_DESKPET_SETTINGS.opacity
  const live2dModel =
    typeof source.live2dModel === 'string' && source.live2dModel.trim()
      ? source.live2dModel.trim().slice(0, 64)
      : DEFAULT_DESKPET_LIVE2D_MODEL

  return {
    name: normalizeName(source),
    live2dModel,
    sizePx,
    opacity,
    allowDrag: source.allowDrag !== false,
    allowIdle: source.allowIdle !== false,
    allowBubble: source.allowBubble !== false,
    hideOnCapture: source.hideOnCapture !== false,
    siteMode,
    sites: normalizeSites(source.sites),
  }
}

/** 取桌宠最终显示的名称（自定义优先，留空回退默认名称） */
export function resolveDeskpetName(name?: string): string {
  return typeof name === 'string' && name.trim()
    ? name.trim().slice(0, 20)
    : DEFAULT_DESKPET_NAME
}

export function normalizeDeskpetPosition(raw: unknown): DeskpetPosition {
  const source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const clamp = (value: unknown, fallback: number) => {
    const num = Number(value)
    if (!Number.isFinite(num)) return fallback
    return Math.max(0, Math.min(4000, Math.round(num)))
  }
  return {
    right: clamp(source.right, DEFAULT_DESKPET_POSITION.right),
    bottom: clamp(source.bottom, DEFAULT_DESKPET_POSITION.bottom),
  }
}

export function normalizeDeskpetAiConfig(raw: unknown): DeskpetAiConfig {
  const source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const baseUrl =
    typeof source.baseUrl === 'string' && source.baseUrl.trim()
      ? source.baseUrl.trim()
      : DEFAULT_DESKPET_AI_CONFIG.baseUrl
  const apiKey = typeof source.apiKey === 'string' ? source.apiKey.trim() : ''
  const model =
    typeof source.model === 'string' && source.model.trim()
      ? source.model.trim()
      : DEFAULT_DESKPET_AI_CONFIG.model
  const systemPrompt =
    typeof source.systemPrompt === 'string' && source.systemPrompt.trim()
      ? source.systemPrompt.trim()
      : DEFAULT_SYSTEM_PROMPT
  return { baseUrl, apiKey, model, systemPrompt }
}

export async function getDeskpetEnabled(): Promise<boolean> {
  const stored = await browser.storage.local.get(DESKPET_ENABLED_KEY)
  return stored[DESKPET_ENABLED_KEY] === true
}

export async function setDeskpetEnabled(enabled: boolean): Promise<void> {
  await browser.storage.local.set({ [DESKPET_ENABLED_KEY]: enabled })
}

export async function getDeskpetSettings(): Promise<DeskpetSettings> {
  const stored = await browser.storage.local.get(DESKPET_SETTINGS_KEY)
  return normalizeDeskpetSettings(stored[DESKPET_SETTINGS_KEY])
}

export async function setDeskpetSettings(
  settings: DeskpetSettings,
): Promise<void> {
  await browser.storage.local.set({
    [DESKPET_SETTINGS_KEY]: normalizeDeskpetSettings(settings),
  })
}

export async function getDeskpetPosition(): Promise<DeskpetPosition> {
  const stored = await browser.storage.local.get(DESKPET_POSITION_KEY)
  return normalizeDeskpetPosition(stored[DESKPET_POSITION_KEY])
}

export async function setDeskpetPosition(
  position: DeskpetPosition,
): Promise<void> {
  await browser.storage.local.set({
    [DESKPET_POSITION_KEY]: normalizeDeskpetPosition(position),
  })
}

export async function getDeskpetAiConfig(): Promise<DeskpetAiConfig> {
  const stored = await browser.storage.local.get(DESKPET_AI_KEY)
  return normalizeDeskpetAiConfig(stored[DESKPET_AI_KEY])
}

export async function setDeskpetAiConfig(
  config: DeskpetAiConfig,
): Promise<void> {
  await browser.storage.local.set({
    [DESKPET_AI_KEY]: normalizeDeskpetAiConfig(config),
  })
}
