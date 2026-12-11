/**
 * FullShot 截图历史记录读写
 *
 * 独立版 popup 与聚合版 popup 共用同一套存储协议，集中在这里避免两处实现漂移：
 * - fullshot:history      历史条目（新的在前）
 * - fullshot:history-limit 最多保留条数
 * - fullshot:last-job     最近一次任务（旧版本兼容）
 * - fullshot:job:<id>     每个任务的分屏截图数据
 */

import webExtensionPolyfill from 'webextension-polyfill'

const browser = webExtensionPolyfill

export const FULLSHOT_HISTORY_KEY = 'fullshot:history'
export const FULLSHOT_HISTORY_LIMIT_KEY = 'fullshot:history-limit'
export const FULLSHOT_LAST_JOB_KEY = 'fullshot:last-job'
export const FULLSHOT_JOB_PREFIX = 'fullshot:job:'

export const DEFAULT_HISTORY_LIMIT = 5
export const MAX_HISTORY_LIMIT = 20

export interface FullshotHistoryEntry {
  id: string
  title?: string
  url?: string
  createdAt: number
}

export interface FullshotLastJob {
  id?: string
  title?: string
  createdAt?: number
}

export interface FullshotHistoryState {
  history: FullshotHistoryEntry[]
  limit: number
  lastJob?: FullshotLastJob
}

/** 把任意输入夹取到允许的历史条数区间 */
export function normalizeHistoryLimit(input: unknown): number {
  const raw = Math.floor(Number(input))
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_HISTORY_LIMIT
  return Math.min(MAX_HISTORY_LIMIT, raw)
}

/** 读取历史与保留条数；旧版本只有 last-job 时迁移成一条历史 */
export async function loadHistoryState(): Promise<FullshotHistoryState> {
  const stored = (await browser.storage.local.get([
    FULLSHOT_HISTORY_KEY,
    FULLSHOT_HISTORY_LIMIT_KEY,
    FULLSHOT_LAST_JOB_KEY,
  ])) as Record<string, unknown>

  const rawHistory = stored[FULLSHOT_HISTORY_KEY]
  const history = Array.isArray(rawHistory)
    ? (rawHistory as FullshotHistoryEntry[]).filter(
        (item) => item && typeof item.id === 'string',
      )
    : []

  const lastJob = stored[FULLSHOT_LAST_JOB_KEY] as FullshotLastJob | undefined
  if (history.length === 0 && lastJob?.id) {
    history.push({
      id: lastJob.id,
      title: lastJob.title || '未命名页面',
      createdAt: lastJob.createdAt || 0,
    })
    await browser.storage.local.set({ [FULLSHOT_HISTORY_KEY]: history })
  }

  return {
    history,
    limit: normalizeHistoryLimit(stored[FULLSHOT_HISTORY_LIMIT_KEY]),
    lastJob,
  }
}

/**
 * 保存保留条数，并把超出上限的历史条目及其截图数据一并清理。
 * 返回清理后的历史列表，供 UI 直接替换。
 */
export async function saveHistoryLimit(
  input: unknown,
  history: FullshotHistoryEntry[],
): Promise<{ history: FullshotHistoryEntry[]; limit: number }> {
  const limit = normalizeHistoryLimit(input)
  await browser.storage.local.set({ [FULLSHOT_HISTORY_LIMIT_KEY]: limit })

  if (history.length <= limit) return { history, limit }

  const kept = history.slice(0, limit)
  const removed = history.slice(limit)
  await browser.storage.local.set({ [FULLSHOT_HISTORY_KEY]: kept })
  await browser.storage.local.remove(
    removed.map((item) => FULLSHOT_JOB_PREFIX + item.id),
  )
  return { history: kept, limit }
}

/** 历史列表中的时间展示：今天显示时分，其他日期显示月-日 */
export function formatHistoryTime(timestamp: number): string {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  const pad = (value: number) => String(value).padStart(2, '0')
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const isToday = date.toDateString() === new Date().toDateString()
  return isToday
    ? `今天 ${time}`
    : `${date.getMonth() + 1}-${pad(date.getDate())} ${time}`
}
