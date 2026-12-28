// 构建准备：生成 manifest.json、复制静态资源、background 与 content scripts
import { runPrepare } from '@extory/shared/build'

import { getManifest } from '../src/manifest'
import { ctx } from './utils'

await runPrepare(ctx, {
  // UI 视图列表（src/<view>/index.html）
  views: ['popup', 'options', 'live2d'],
  // 桌宠需要复制 content scripts（deskpet.js）
  contentScripts: true,
  getManifest,
})
