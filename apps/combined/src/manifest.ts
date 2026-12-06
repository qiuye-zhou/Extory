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
        16: './assets/fullshot/logo-16.png',
        48: './assets/fullshot/logo-48.png',
        128: './assets/fullshot/logo-128.png',
      },
      default_popup: './dist/popup/index.html',
      default_title: 'Extory 工具箱',
    },
    icons: {
      16: './assets/fullshot/logo-16.png',
      48: './assets/fullshot/logo-48.png',
      128: './assets/fullshot/logo-128.png',
    },
    background: {
      service_worker: './dist/background/index.js',
      type: 'module' as const,
    },
    content_security_policy: {
      extension_pages: isDev
        ? // 开发模式下，允许加载本地开发服务器脚本以方便调试
          `script-src 'self' http://localhost:${port}; object-src 'self'`
        : "script-src 'self'; object-src 'self'",
    },
    web_accessible_resources: [
      {
        resources: ['assets/*'],
        // 仅允许扩展自身页面访问资源，防止外部网站指纹识别
        matches: ['chrome-extension://*/*'],
      },
    ],
  }

  // qiuyetab：接管新标签页
  const qiuyetab: ManifestFragment = {
    chrome_url_overrides: { newtab: './dist/newtab/index.html' },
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

  return mergeManifests(base, qiuyetab, fullshot, codetool)
}
