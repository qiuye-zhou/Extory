import fs from 'fs-extra'
import type { Manifest } from 'webextension-polyfill'

import { isDev, port } from '../scripts/utils'

// 生成独立版 deskpet 扩展 manifest
export async function getManifest() {
  const pkg = await fs.readJson('package.json')

  const manifest: Manifest.WebExtensionManifest = {
    manifest_version: 3,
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
      default_title: 'Extory 桌宠',
    },
    icons: {
      16: './assets/logo-16.png',
      48: './assets/logo-48.png',
      128: './assets/logo-128.png',
    },
    permissions: ['storage', 'tabs', 'scripting'],
    host_permissions: ['<all_urls>'],
    background: {
      service_worker: './dist/background/index.js',
      type: 'module',
    },
    options_ui: {
      page: './dist/options/index.html',
      open_in_tab: true,
    },
    content_scripts: [
      {
        matches: ['<all_urls>'],
        js: ['./dist/content-scripts/deskpet.js'],
        run_at: 'document_idle',
      },
    ],
    content_security_policy: {
      extension_pages: isDev
        ? // 开发模式下，允许加载本地开发服务器脚本以方便调试；Live2D Cubism Core 需要 WebAssembly
          `script-src 'self' 'wasm-unsafe-eval' http://localhost:${port}; object-src 'self'`
        : "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    web_accessible_resources: [
      {
        // 内容脚本以透明 iframe 嵌入 Live2D 渲染页
        resources: ['dist/live2d/*'],
        matches: ['<all_urls>'],
      },
    ],
  }

  return manifest
}
