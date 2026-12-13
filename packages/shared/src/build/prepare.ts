/**
 * 通用的扩展构建准备流程
 *
 * 从三个插件项目几乎相同的 scripts/prepare.ts 抽取，差异点
 * （视图列表、是否有 content-scripts）通过 options 配置。
 */

import fs from 'fs-extra'
import chokidar from 'chokidar'
import type { Manifest } from 'webextension-polyfill'

import { isDev, port, log, type BuildContext } from './context'
import { writeManifest } from './manifest'

export interface PrepareOptions {
  /** UI 视图目录名列表（src/<view>/index.html），用于生成 dev 占位页面 */
  views?: string[]
  /** 是否复制 src/content-scripts 到 extension/dist/content-scripts */
  contentScripts?: boolean
  /** 返回完整 manifest 的函数（各包的 src/manifest.ts 导出） */
  getManifest: () => Promise<Manifest.WebExtensionManifest>
}

/**
 * 执行构建准备：生成 manifest.json、复制静态资源 / background / content scripts。
 * 开发环境下额外生成 dev server 占位 html 并监听文件变化。
 *
 * 各扩展包的 scripts/prepare.ts 只需：
 *   const ctx = createBuildContext(rootDir)
 *   await runPrepare(ctx, { views: ['popup', 'newtab'], getManifest })
 */
export async function runPrepare(
  ctx: BuildContext,
  options: PrepareOptions,
): Promise<void> {
  const { views = [], contentScripts = false, getManifest } = options

  // 为开发环境的入口生成占位 index.html，指向 Vite dev server
  async function stubIndexHtml() {
    for (const view of views) {
      await fs.ensureDir(ctx.r(`extension/dist/${view}`))
      let data = await fs.readFile(ctx.r(`src/${view}/index.html`), 'utf-8')
      // 将 index.html 中的 "./main.ts" 替换为开发服务器地址，通过 Vite 热更新加载入口
      data = data.replace(
        '"./main.ts"',
        `"http://localhost:${port}/${view}/main.ts"`,
      )
      await fs.writeFile(
        ctx.r(`extension/dist/${view}/index.html`),
        data,
        'utf-8',
      )
      log(
        'Vite',
        `${view}: dev server started at http://localhost:${port}/${view}/index.html`,
      )
    }
  }

  // 复制 public 目录下的静态资源到 extension/assets 目录
  async function copyPublicAssets() {
    try {
      await fs.ensureDir(ctx.r('extension'))

      const publicDir = ctx.r('public')
      if (!(await fs.pathExists(publicDir))) return

      await fs.ensureDir(ctx.r('extension/assets'))
      for (const file of await fs.readdir(publicDir)) {
        await fs.copy(ctx.r('public', file), ctx.r('extension/assets', file), {
          overwrite: true,
        })
      }

      log('PRE', 'copied public assets to extension directory')
    } catch (error) {
      console.error('Error copying public assets:', error)
    }
  }

  // 复制 background 脚本到 extension/dist/background 目录
  async function copyBackground() {
    try {
      await fs.ensureDir(ctx.r('extension/dist/background'))
      await fs.copy(
        ctx.r('src/background/index.js'),
        ctx.r('extension/dist/background/index.js'),
        { overwrite: true },
      )
      log('PRE', 'copied background script')
    } catch (error) {
      console.error('Error copying background script:', error)
    }
  }

  // 复制 content_scripts 到 extension/dist/content-scripts 目录
  async function copyContentScripts() {
    try {
      const srcDir = ctx.r('src/content-scripts')
      if (!(await fs.pathExists(srcDir))) return

      await fs.ensureDir(ctx.r('extension/dist/content-scripts'))
      for (const file of await fs.readdir(srcDir)) {
        await fs.copy(
          ctx.r('src/content-scripts', file),
          ctx.r('extension/dist/content-scripts', file),
          { overwrite: true },
        )
      }
      log('PRE', 'copied content scripts')
    } catch (error) {
      console.error('Error copying content scripts:', error)
    }
  }

  await Promise.all([
    writeManifest(ctx, getManifest),
    copyPublicAssets(),
    copyBackground(),
    contentScripts ? copyContentScripts() : Promise.resolve(),
  ])

  if (isDev) {
    stubIndexHtml()
    // 监听 html 文件变化，重新生成占位 index.html
    chokidar.watch(ctx.r('src/**/*.html')).on('change', () => {
      stubIndexHtml()
    })
    // 监听 manifest.ts 和 package.json 变化，重新生成 manifest.json
    chokidar
      .watch([ctx.r('src/manifest.ts'), ctx.r('package.json')])
      .on('change', () => {
        writeManifest(ctx, getManifest)
      })
    // 监听 public 目录变化，重新复制静态资源
    chokidar.watch(ctx.r('public/**/*')).on('change', () => {
      copyPublicAssets()
    })
    // 监听 background 脚本变化，重新复制
    chokidar.watch(ctx.r('src/background/index.js')).on('change', () => {
      copyBackground()
    })
    // 监听 content_scripts 变化，重新复制
    if (contentScripts) {
      chokidar.watch(ctx.r('src/content-scripts/**/*')).on('change', () => {
        copyContentScripts()
      })
    }
  }
}
