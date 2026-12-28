import fs from 'fs-extra'
import type { Manifest } from 'webextension-polyfill'

import { mergeManifests, type ManifestFragment } from '@extory/shared/build'
import { isDev, port } from '../scripts/utils'

// 生成聚合版 manifest：
// 骨架字段（action/background/CSP 等）+ 各功能包的 manifest 片段，
// 权限取并集，chrome_url_overrides 与 content_scripts 由片段提供
export async function getManifest(): Promise<Manifest.WebExtensionManifest> {
  const pkg = await fs.readJson('package.json')

  // 骨架：聚合 popup（启动器）与统一的 background
  const base = {
    manifest_version: 3 as const,
    name: pkg.displayName || pkg.name,
    version: pkg.version,
    description: pkg.description,
    action: {
      default_icon: {
        16: './assets/logo-16.png',
        48: './assets/logo-48.png',
        128: './assets/logo-128.png',
      },
      default_popup: './dist/popup/index.html',
      default_title: 'Extory 工具箱',
    },
    icons: {
      16: './assets/logo-16.png',
      48: './assets/logo-48.png',
      128: './assets/logo-128.png',
    },
    background: {
      service_worker: './dist/background/index.js',
      type: 'module' as const,
    },
    content_security_policy: {
      extension_pages: isDev
        ? // 开发模式下，允许加载本地开发服务器脚本以方便调试；Live2D Cubism Core 需要 WebAssembly
          `script-src 'self' 'wasm-unsafe-eval' http://localhost:${port}; object-src 'self'`
        : "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    web_accessible_resources: [
      {
        resources: ['assets/*'],
        // 仅允许扩展自身页面访问资源，防止外部网站指纹识别
        matches: ['chrome-extension://*/*'],
      },
    ],
  }

  // qiuyetab：新标签页由 background 监听 tabs.onCreated 按设置接管（可运行时开关）
  const qiuyetab: ManifestFragment = {
    permissions: ['tabs', 'storage', 'activeTab'],
  }

  // fullshot：content script 注入与截图相关权限
  const fullshot: ManifestFragment = {
    permissions: ['scripting', 'contextMenus', 'unlimitedStorage'],
    host_permissions: ['<all_urls>'],
    content_scripts: [
      {
        matches: ['<all_urls>'],
        js: ['./dist/content-scripts/index.js'],
        run_at: 'document_idle',
      },
    ],
  }

  // codetool：右键菜单
  const codetool: ManifestFragment = {
    permissions: ['contextMenus'],
  }

  // deskpet：网页桌宠 content script 与 Live2D 素材
  const deskpet: ManifestFragment = {
    permissions: ['storage', 'scripting'],
    content_scripts: [
      {
        matches: ['<all_urls>'],
        js: ['./dist/content-scripts/deskpet.js'],
        run_at: 'document_idle',
      },
    ],
    web_accessible_resources: [
      {
        // 内容脚本以透明 iframe 嵌入 Live2D 渲染页
        resources: ['dist/live2d/*'],
        matches: ['<all_urls>'],
      },
    ],
  }

  return mergeManifests(base, qiuyetab, fullshot, codetool, deskpet)
}
