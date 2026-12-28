/* global chrome */
// Extory 聚合版 background：组装各功能的监听器
//
// 冲突说明：
// - 消息协议已带功能前缀（fullshot:* / fetch-url），互不冲突
// - 右键菜单 ID 各不相同（fullshot-page-pdf / open-codetool-panel）
// - 但各独立版本都会在 onInstalled 中 removeAll —— 聚合后必须只清理一次，
//   再由各功能导出的 installMenus 依次重建

import { installMenus as installCodetoolMenus } from './codetool.js'
import './deskpet.js'
import { installMenus as installFullshotMenus } from './fullshot.js'
import './qiuyetab.js'

chrome.runtime.onInstalled.addListener(() => {
  // 统一清理右键菜单后，依次重建各功能的菜单
  chrome.contextMenus.removeAll(() => {
    installFullshotMenus()
    installCodetoolMenus()
  })
})
