// 聚合版构建准备：
// 1. 组装三个功能包的独立构建产物到本包 extension/ 目录
// 2. 复制聚合 background
// 3. 用 mergeManifests 生成聚合 manifest.json
import fs from 'fs-extra'

import { writeManifest } from '@extory/shared/build'

import { getManifest } from '../src/manifest'
import { ctx, log } from './utils'

/** 各功能包的独立构建产物目录 */
const EXTENSION_DIRS = {
  qiuyetab: ctx.r('../../extensions/qiuyetab/extension'),
  fullshot: ctx.r('../../extensions/fullshot/extension'),
  codetool: ctx.r('../../extensions/codetool/extension'),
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

  // 2. fullshot 的 content scripts（fullshot background 通过固定路径注入）
  await copyDir(
    `${EXTENSION_DIRS.fullshot}/dist/content-scripts`,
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

await assemble()
await copyAppAssets()
await writeManifest(ctx, getManifest)
