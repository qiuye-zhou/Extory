// 聚合版构建准备：
// 1. 组装三个功能包的独立构建产物到本包 extension/ 目录
// 2. 复制聚合 background
// 3. 用 mergeManifests 生成聚合 manifest.json
import { join } from 'node:path'

import fs from 'fs-extra'

import { writeManifest } from '@extory/shared/build'

import { getManifest } from '../src/manifest'
import { ctx, log } from './utils'

/** 各功能包的独立构建产物目录 */
const EXTENSION_DIRS = {
  qiuyetab: ctx.r('../../extensions/qiuyetab/extension'),
  fullshot: ctx.r('../../extensions/fullshot/extension'),
  codetool: ctx.r('../../extensions/codetool/extension'),
  deskpet: ctx.r('../../extensions/deskpet/extension'),
} as const

/** 复制目录下的所有文件到目标目录（平铺，不保留子结构） */
async function copyDirFlat(srcDir: string, destDir: string): Promise<void> {
  if (!(await fs.pathExists(srcDir))) return
  await fs.ensureDir(destDir)
  for (const file of await fs.readdir(srcDir)) {
    const srcPath = `${srcDir}/${file}`
    if (await fs.stat(srcPath).then((s) => s.isDirectory())) continue
    await fs.copy(srcPath, `${destDir}/${file}`, { overwrite: true })
  }
}

/** 复制整个目录 */
function copyDir(srcDir: string, destDir: string): Promise<void> {
  return fs.copy(srcDir, destDir, { overwrite: true })
}

async function assemble(): Promise<void> {
  const ext = ctx.r('extension')

  // 1. 各功能 UI 视图：保持 dist/<view> 路径不变，
  //    各视图 html 内部对 ../assets/* 的相对引用才能继续生效
  //    （qiuyetab 的 popup / fullshot 的 popup 与 newtab 视图为未使用脚手架或已被聚合 popup 替代，不复制）
  await copyDir(`${EXTENSION_DIRS.qiuyetab}/dist/newtab`, `${ext}/dist/newtab`)
  await copyDir(`${EXTENSION_DIRS.fullshot}/dist/viewer`, `${ext}/dist/viewer`)
  await copyDir(`${EXTENSION_DIRS.codetool}/dist/panel`, `${ext}/dist/panel`)
  await copyDir(`${EXTENSION_DIRS.deskpet}/dist/options`, `${ext}/dist/options`)
  await copyDir(`${EXTENSION_DIRS.deskpet}/dist/live2d`, `${ext}/dist/live2d`)

  // 2. 各功能的 content scripts（fullshot 的 index.js 与 deskpet 的 deskpet.js 合并到同一目录）
  await copyDir(
    `${EXTENSION_DIRS.fullshot}/dist/content-scripts`,
    `${ext}/dist/content-scripts`,
  )
  await copyDir(
    `${EXTENSION_DIRS.deskpet}/dist/content-scripts`,
    `${ext}/dist/content-scripts`,
  )

  // 3. dist/assets 并集（Vite 内容哈希文件名，跨包不会冲突）
  for (const dir of Object.values(EXTENSION_DIRS)) {
    await copyDirFlat(`${dir}/dist/assets`, `${ext}/dist/assets`)
  }

  // 4. 静态资源按功能命名空间存放（logo.png 等同名文件内容不同，不能平铺）
  for (const [name, dir] of Object.entries(EXTENSION_DIRS)) {
    await copyDir(`${dir}/assets`, `${ext}/assets/${name}`)
  }

  // 桌宠 Live2D 运行时与模型目录放到 assets/live2d（独立版与聚合版 iframe 统一路径）
  await copyDir(
    `${EXTENSION_DIRS.deskpet}/assets/live2d`,
    `${ext}/assets/live2d`,
  )

  // 5. 聚合 background（src/background/*.js → dist/background/）
  await fs.ensureDir(`${ext}/dist/background`)
  for (const file of await fs.readdir(ctx.r('src/background'))) {
    await fs.copy(
      ctx.r('src/background', file),
      `${ext}/dist/background/${file}`,
      { overwrite: true },
    )
  }

  log('PRE', 'assembled feature packages into extension directory')
}

/** 复制聚合应用自身的品牌图标（public/* → extension/assets/） */
async function copyAppAssets(): Promise<void> {
  const publicDir = ctx.r('public')
  if (!(await fs.pathExists(publicDir))) return
  await fs.copy(publicDir, ctx.r('extension/assets'), { overwrite: true })
  log('PRE', 'copied app assets to extension directory')
}

/**
 * 清理未被引用的 assets。
 *
 * combined 只装配 newtab / viewer / panel 三个视图，但 copyDirFlat 会把各功能包为
 * 自身 popup 等视图产出的 chunk 一并平铺进来，形成永不加载的死代码。
 * 这里以装配后的入口为起点做一次可达性分析：Vite 产出的 chunk 引用都是字面量
 * 文件名（含 `import('./xxx-hash.js')` 动态导入），因此按文件名匹配即可，
 * 不在可达集合中的 .js/.css 一律删除。
 *
 * 安全阀：若判定为不可达的比例超过一半，说明分析前提可能已变（例如产物格式调整），
 * 此时跳过删除，只打印提示，避免误删导致扩展运行时缺 chunk。
 */
async function pruneUnusedAssets(): Promise<void> {
  const distDir = ctx.r('extension/dist')
  const assetsDir = join(distDir, 'assets')
  if (!(await fs.pathExists(assetsDir))) return

  const candidates = (await fs.readdir(assetsDir)).filter((f) =>
    /\.(js|css)$/.test(f),
  )
  if (!candidates.length) return

  // 起点：所有 HTML 入口，以及 background / content-scripts 等非 assets 脚本
  const seeds: string[] = []
  async function collectSeeds(dir: string): Promise<void> {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (full === assetsDir) continue
        await collectSeeds(full)
      } else if (/\.(html|js|css|json)$/.test(entry.name)) {
        seeds.push(await fs.readFile(full, 'utf8'))
      }
    }
  }
  await collectSeeds(distDir)

  // 广度优先：被引用到的 chunk 内容继续参与下一轮匹配
  const reached = new Set<string>()
  let corpus = seeds.join('\n')
  for (let changed = true; changed;) {
    changed = false
    for (const file of candidates) {
      if (reached.has(file) || !corpus.includes(file)) continue
      reached.add(file)
      corpus += `\n${await fs.readFile(join(assetsDir, file), 'utf8')}`
      changed = true
    }
  }

  const unused = candidates.filter((f) => !reached.has(f))
  if (!unused.length) return

  if (unused.length > candidates.length / 2) {
    log(
      'WARN',
      `skip pruning: ${unused.length}/${candidates.length} assets look unreachable`,
    )
    return
  }

  await Promise.all(unused.map((f) => fs.remove(join(assetsDir, f))))
  log('PRE', `pruned ${unused.length} unused asset(s)`)
}

await assemble()
await copyAppAssets()
await pruneUnusedAssets()
await writeManifest(ctx, getManifest)
