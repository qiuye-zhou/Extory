/**
 * 扩展消息通信封装
 *
 * 约定消息格式为 { type: string; payload?: unknown }，type 使用
 * '<功能名>:<动作>' 命名（如 'fullshot:start'），合并版扩展中靠前缀区分各功能。
 *
 * 注意：background 与 content script 目前是直接复制的原生脚本（未打包），
 * 无法引用本模块；本封装供 Vue UI（popup/newtab/options，经 Vite 打包）使用。
 */

import webExtensionPolyfill from 'webextension-polyfill'
import type { Runtime } from 'webextension-polyfill'

const browser = webExtensionPolyfill

export interface ExtensionMessage<T = unknown> {
  type: string
  payload?: T
}

/**
 * 向 background（或其他扩展页面）发送消息
 * @param type 消息类型，如 'fullshot:start'
 * @param payload 可选载荷
 */
export async function sendMessage<R = unknown, T = unknown>(
  type: string,
  payload?: T,
): Promise<R> {
  return browser.runtime.sendMessage({
    type,
    payload,
  } satisfies ExtensionMessage<T>)
}

/**
 * 向指定标签页的 content script 发送消息
 */
export async function sendTabMessage<R = unknown, T = unknown>(
  tabId: number,
  type: string,
  payload?: T,
): Promise<R> {
  return browser.tabs.sendMessage(tabId, {
    type,
    payload,
  } satisfies ExtensionMessage<T>)
}

/**
 * 注册消息监听器，只处理匹配 type 的消息
 *
 * 返回值会作为 sendResponse 的结果回传给发送方；
 * 未匹配的消息返回 undefined，交由其他监听器处理。
 */
export function onMessage<T = unknown, R = unknown>(
  type: string,
  handler: (
    payload: T | undefined,
    sender: Runtime.MessageSender,
  ) => Promise<R> | R,
): void {
  browser.runtime.onMessage.addListener(
    (message: unknown, sender: Runtime.MessageSender) => {
      const msg = message as ExtensionMessage<T> | undefined
      if (msg?.type === type) {
        return handler(msg.payload, sender)
      }
    },
  )
}
