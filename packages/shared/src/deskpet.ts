/**
 * 桌宠（deskpet）配置读写封装
 *
 * 存储键（chrome.storage.local）：
 * - deskpet:enabled       布尔值，缺省 false（默认关闭）
 * - deskpet:settings      外观 / 行为 / 站点范围设置
 * - deskpet:position      桌宠位置（距视口右下角像素）
 * - deskpet:ai            OpenAI 兼容的对话接口配置
 * - deskpet:custom-image  自定义形象图片（data URL）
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
export const DESKPET_CUSTOM_IMAGE_KEY = 'deskpet:custom-image'

export type DeskpetVariant = 'chibi' | 'mature' | 'custom'
export type DeskpetSize = 'sm' | 'md' | 'lg'
export type DeskpetSiteMode = 'all' | 'allow' | 'block'
export type DeskpetVariantNames = Record<DeskpetVariant, string>

/** 各形象未自定义时的默认名称 */
export const DESKPET_VARIANT_DEFAULT_NAMES: DeskpetVariantNames = {
  chibi: '大飞鱼·Q版',
  mature: '大飞鱼·成熟版',
  custom: '自定义形象',
}

export interface DeskpetSettings {
  /** 每个形象各自的自定义名称，留空时使用 DESKPET_VARIANT_DEFAULT_NAMES 中的默认名称 */
  variantNames: DeskpetVariantNames
  variant: DeskpetVariant
  size: DeskpetSize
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

export interface DeskpetVariantOption {
  id: Exclude<DeskpetVariant, 'custom'>
  name: string
  character: string
}

/** 内置角色形态注册表（与 public/characters/<character>/ 下的素材对应） */
export const DESKPET_VARIANTS: DeskpetVariantOption[] = [
  {
    id: 'chibi',
    name: DESKPET_VARIANT_DEFAULT_NAMES.chibi,
    character: 'dafeiyu',
  },
  {
    id: 'mature',
    name: DESKPET_VARIANT_DEFAULT_NAMES.mature,
    character: 'dafeiyu',
  },
]

export const DEFAULT_DESKPET_SETTINGS: DeskpetSettings = {
  variantNames: { chibi: '', mature: '', custom: '' },
  variant: 'chibi',
  size: 'md',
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

/** 各尺寸档位对应的桌宠显示高度（px） */
export const DESKPET_SIZE_PX: Record<DeskpetSize, number> = {
  sm: 72,
  md: 96,
  lg: 128,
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

function normalizeVariantNames(raw: unknown): DeskpetVariantNames {
  const source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const pick = (key: DeskpetVariant) =>
    typeof source[key] === 'string'
      ? (source[key] as string).trim().slice(0, 20)
      : ''
  return {
    chibi: pick('chibi'),
    mature: pick('mature'),
    custom: pick('custom'),
  }
}

export function normalizeDeskpetSettings(raw: unknown): DeskpetSettings {
  const source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const variant: DeskpetVariant =
    source.variant === 'mature' || source.variant === 'custom'
      ? source.variant
      : 'chibi'
  const size: DeskpetSize =
    source.size === 'sm' || source.size === 'lg' ? source.size : 'md'
  const siteMode: DeskpetSiteMode =
    source.siteMode === 'allow' || source.siteMode === 'block'
      ? source.siteMode
      : 'all'
  const opacityRaw = Number(source.opacity)
  const opacity = Number.isFinite(opacityRaw)
    ? Math.max(0.3, Math.min(1, opacityRaw))
    : DEFAULT_DESKPET_SETTINGS.opacity
  const hasVariantNames =
    !!source.variantNames && typeof source.variantNames === 'object'
  const variantNames = normalizeVariantNames(source.variantNames)
  // 兼容旧版单一全局 name：迁移到当前选中形象
  if (
    !hasVariantNames &&
    typeof source.name === 'string' &&
    source.name.trim()
  ) {
    variantNames[variant] = source.name.trim().slice(0, 20)
  }

  return {
    variantNames,
    variant,
    size,
    opacity,
    allowDrag: source.allowDrag !== false,
    allowIdle: source.allowIdle !== false,
    allowBubble: source.allowBubble !== false,
    hideOnCapture: source.hideOnCapture !== false,
    siteMode,
    sites: normalizeSites(source.sites),
  }
}

/** 取某个形象最终显示的名称（自定义优先，留空回退默认名称） */
export function resolveDeskpetVariantName(
  variant: DeskpetVariant,
  variantNames?: Partial<DeskpetVariantNames>,
): string {
  const custom = variantNames?.[variant]
  return typeof custom === 'string' && custom.trim()
    ? custom.trim().slice(0, 20)
    : DESKPET_VARIANT_DEFAULT_NAMES[variant]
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

export async function getDeskpetCustomImage(): Promise<string | null> {
  const stored = await browser.storage.local.get(DESKPET_CUSTOM_IMAGE_KEY)
  const value = stored[DESKPET_CUSTOM_IMAGE_KEY]
  return typeof value === 'string' && value ? value : null
}

export async function setDeskpetCustomImage(
  dataUrl: string | null,
): Promise<void> {
  if (dataUrl) {
    await browser.storage.local.set({ [DESKPET_CUSTOM_IMAGE_KEY]: dataUrl })
  } else {
    await browser.storage.local.remove(DESKPET_CUSTOM_IMAGE_KEY)
  }
}
