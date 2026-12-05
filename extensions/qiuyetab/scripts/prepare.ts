// 构建准备：生成 manifest.json、复制静态资源与 background 脚本
// 具体流程由 @extory/shared 的 runPrepare 提供，本文件只声明 qiuyetab 的差异配置
import { runPrepare } from '@extory/shared/build'

import { getManifest } from '../src/manifest'
import { ctx } from './utils'

await runPrepare(ctx, {
  // UI 视图列表（src/<view>/index.html）
  views: ['popup', 'newtab'],
  // qiuyetab 无 content scripts
  contentScripts: false,
  getManifest,
})
