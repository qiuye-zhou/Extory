/**
 * 构建上下文与环境工具
 *
 * 从三个插件项目完全相同的 scripts/utils.ts 抽取。
 * 差异点：r() 不再基于 __dirname 推算，而是显式传入扩展包根目录，
 * 使同一段构建代码可服务于 workspace 中的任意包。
 */

import process from 'node:process'
import { resolve } from 'node:path'
import { bgCyan, black } from 'kolorist'

/** dev server 端口号，优先使用环境变量 PORT */
export const port = Number(process.env.PORT || '') || 2233

/** 是否为开发环境 */
export const isDev = process.env.NODE_ENV !== 'production'

/** 是否为 Firefox 扩展构建 */
export const isFirefox = process.env.EXTENSION === 'firefox'

export interface BuildContext {
  /** 扩展包根目录（绝对路径） */
  rootDir: string
  /** 返回 rootDir 下的目标路径 */
  r: (...args: string[]) => string
}

/**
 * 创建构建上下文
 * @param rootDir 扩展包根目录，一般传 import.meta.dirname 的上两级
 */
export function createBuildContext(rootDir: string): BuildContext {
  return {
    rootDir,
    r: (...args: string[]) => resolve(rootDir, ...args),
  }
}

/** 带彩色前缀的日志输出 */
export function log(name: string, message: string) {
  console.log(black(bgCyan(` ${name} `)), message)
}
