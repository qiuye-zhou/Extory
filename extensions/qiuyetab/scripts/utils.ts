// 构建脚本适配层：对接 @extory/shared 的构建工具
// 保持与原 scripts/utils.ts 相同的导出（port/r/isDev/isFirefox/log），
// vite.config.ts 与 src/manifest.ts 无需任何改动
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  createBuildContext,
  isDev,
  isFirefox,
  log,
  type BuildContext,
} from '@extory/shared/build'

const __dirname = dirname(fileURLToPath(import.meta.url))

// 各扩展使用独立端口，避免 monorepo 中并行 dev 冲突（qiuyetab 保持原 2233）
export const port = Number(process.env.PORT || '') || 2233

// 构建上下文：rootDir 为本扩展包根目录
export const ctx: BuildContext = createBuildContext(resolve(__dirname, '..'))

// 返回扩展包根目录下的目标路径
export const r = ctx.r

export { isDev, isFirefox, log }
