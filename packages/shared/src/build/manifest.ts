/**
 * manifest 生成与合并
 *
 * writeManifest 从三个插件项目相同的 scripts/manifest.ts 抽取；
 * mergeManifests 为合并版扩展（apps/combined）提供片段聚合能力。
 */

import fs from 'fs-extra'
import type { Manifest } from 'webextension-polyfill'

import { log, type BuildContext } from './context'

/** manifest 片段：各功能包对外暴露的可合并配置 */
export type ManifestFragment = Partial<Manifest.WebExtensionManifest>

/**
 * 生成 manifest.json 文件到 extension/ 目录
 * @param getManifest 返回完整 manifest 的函数（各包的 src/manifest.ts 导出）
 */
export async function writeManifest(
  ctx: BuildContext,
  getManifest: () => Promise<Manifest.WebExtensionManifest>,
): Promise<void> {
  await fs.writeJSON(ctx.r('extension/manifest.json'), await getManifest(), {
    spaces: 2,
  })
  log('PRE', 'write manifest.json')
}

/** 这些 key 做数组并集合并（去重） */
const UNION_KEYS = new Set([
  'permissions',
  'host_permissions',
  'optional_permissions',
  'optional_host_permissions',
])

/** 这些 key 做数组拼接合并 */
const CONCAT_KEYS = new Set(['content_scripts', 'web_accessible_resources'])

/** 这些 key 做对象浅合并 */
const OBJECT_MERGE_KEYS = new Set(['commands', 'icons'])

/**
 * 合并多个 manifest 片段，用于构建合并版扩展
 *
 * 合并规则：
 * - permissions / host_permissions：并集去重
 * - content_scripts / web_accessible_resources：数组拼接
 * - commands / icons：对象浅合并（key 冲突时后者覆盖）
 * - 其余单值字段（如 action、chrome_url_overrides、background）：
 *   重复且值不同视为配置冲突，抛出错误，避免静默覆盖
 *
 * @param base 基础 manifest（通常来自聚合应用，定义 name/version/background 等骨架字段）
 * @param fragments 各功能包的 manifest 片段
 */
export function mergeManifests(
  base: ManifestFragment,
  ...fragments: ManifestFragment[]
): Manifest.WebExtensionManifest {
  const merged: Record<string, unknown> = { ...base }

  for (const fragment of fragments) {
    for (const [key, value] of Object.entries(fragment)) {
      if (value === undefined) continue

      if (UNION_KEYS.has(key)) {
        const existing = (merged[key] as string[] | undefined) ?? []
        merged[key] = [...new Set([...existing, ...(value as string[])])]
      } else if (CONCAT_KEYS.has(key)) {
        const existing = (merged[key] as unknown[] | undefined) ?? []
        merged[key] = [...existing, ...(value as unknown[])]
      } else if (OBJECT_MERGE_KEYS.has(key)) {
        merged[key] = {
          ...((merged[key] as object) ?? {}),
          ...(value as object),
        }
      } else if (merged[key] !== undefined && merged[key] !== value) {
        throw new Error(
          `[extory] manifest 合并冲突：字段 "${key}" 在多个片段中定义了不同的值，请检查各功能包的 manifest 片段`,
        )
      } else {
        merged[key] = value
      }
    }
  }

  return merged as unknown as Manifest.WebExtensionManifest
}
