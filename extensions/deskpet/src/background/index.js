/* global chrome */
// deskpet 后台：
// 1. 开启桌宠时向已打开的网页补注入 content script
// 2. 代理 OpenAI 兼容的 AI 对话请求（避免网页 CORS / CSP 限制）
// 3. 打开桌宠设置页

const DESKPET_ENABLED_KEY = 'deskpet:enabled'
const DESKPET_AI_KEY = 'deskpet:ai'
const DESKPET_CONTENT_SCRIPT = 'dist/content-scripts/deskpet.js'
const DESKPET_OPTIONS_PAGE = 'dist/options/index.html'

const DEFAULT_BASE_URL = 'https://api.openai.com/v1'
const DEFAULT_MODEL = 'gpt-4o-mini'
const DEFAULT_SYSTEM_PROMPT =
  '你是「大飞鱼」，一只住在浏览器里的蓝色鲸鱼女仆桌宠。请用简短、可爱、友善的中文回复用户，保持轻松的语气，不要输出过长的内容。'
const AI_TIMEOUT_MS = 45_000

// ---- 向已打开标签页注入脚本 ----

function isInjectableUrl(url) {
  return /^(https?|file):\/\//i.test(url || '')
}

async function injectIntoAllTabs() {
  let tabs = []
  try {
    tabs = await chrome.tabs.query({})
  } catch (err) {
    console.warn('[deskpet] 查询标签页失败:', err)
    return
  }

  await Promise.all(
    tabs.map(async (tab) => {
      if (typeof tab.id !== 'number') return
      const url = tab.url || tab.pendingUrl || ''
      if (!isInjectableUrl(url)) return
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: false },
          files: [DESKPET_CONTENT_SCRIPT],
        })
      } catch {
        // 受限页面（浏览器内部页、权限未开启等）直接跳过
      }
    }),
  )
}

async function injectIfEnabled() {
  try {
    const stored = await chrome.storage.local.get(DESKPET_ENABLED_KEY)
    if (stored[DESKPET_ENABLED_KEY] === true) {
      await injectIntoAllTabs()
    }
  } catch (err) {
    console.warn('[deskpet] 初始化注入失败:', err)
  }
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return
  const change = changes[DESKPET_ENABLED_KEY]
  if (change && change.newValue === true && change.oldValue !== true) {
    void injectIntoAllTabs()
  }
})

chrome.runtime.onInstalled.addListener(() => {
  void injectIfEnabled()
})

chrome.runtime.onStartup.addListener(() => {
  void injectIfEnabled()
})

// ---- OpenAI 兼容 AI 对话代理 ----

function normalizeAiConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const baseUrl =
    typeof source.baseUrl === 'string' && source.baseUrl.trim()
      ? source.baseUrl.trim()
      : DEFAULT_BASE_URL
  const apiKey = typeof source.apiKey === 'string' ? source.apiKey.trim() : ''
  const model =
    typeof source.model === 'string' && source.model.trim()
      ? source.model.trim()
      : DEFAULT_MODEL
  const systemPrompt =
    typeof source.systemPrompt === 'string' && source.systemPrompt.trim()
      ? source.systemPrompt.trim()
      : DEFAULT_SYSTEM_PROMPT
  return { baseUrl, apiKey, model, systemPrompt }
}

async function loadAiConfig(override) {
  if (override && typeof override === 'object') {
    return normalizeAiConfig(override)
  }
  const stored = await chrome.storage.local.get(DESKPET_AI_KEY)
  return normalizeAiConfig(stored[DESKPET_AI_KEY])
}

function buildChatEndpoint(baseUrl) {
  const trimmed = (baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed
  return `${trimmed}/chat/completions`
}

function extractReply(data) {
  const content = data?.choices?.[0]?.message?.content
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('')
      .trim()
  }
  return ''
}

async function requestChat(config, messages) {
  if (!config.apiKey) {
    return {
      ok: false,
      code: 'NOT_CONFIGURED',
      error: '尚未配置 AI API Key，请前往桌宠设置填写',
    }
  }

  const endpoint = buildChatEndpoint(config.baseUrl)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS)

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        stream: false,
      }),
      signal: controller.signal,
    })

    const text = await res.text()
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = null
    }

    if (!res.ok) {
      const detail =
        data?.error?.message ||
        data?.message ||
        (text ? text.slice(0, 300) : '') ||
        `HTTP ${res.status}`
      return { ok: false, error: `AI 请求失败（${res.status}）：${detail}` }
    }

    const reply = extractReply(data)
    if (!reply) return { ok: false, error: 'AI 返回了空内容' }
    return { ok: true, reply }
  } catch (err) {
    const message =
      err?.name === 'AbortError'
        ? 'AI 请求超时，请稍后重试'
        : err?.message || String(err)
    return { ok: false, error: `AI 请求失败：${message}` }
  } finally {
    clearTimeout(timer)
  }
}

async function handleChat(message) {
  const config = await loadAiConfig(message.config)
  const history = Array.isArray(message.messages) ? message.messages : []
  const safeHistory = history
    .filter(
      (item) =>
        item &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string' &&
        item.content.trim(),
    )
    .slice(-12)
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, 4000),
    }))

  if (!safeHistory.length) return { ok: false, error: '消息为空' }

  const messages = [
    { role: 'system', content: config.systemPrompt },
    ...safeHistory,
  ]
  return requestChat(config, messages)
}

async function handleTestAi(message) {
  const config = await loadAiConfig(message.config)
  return requestChat(config, [
    { role: 'system', content: config.systemPrompt },
    { role: 'user', content: '请简短回复：连接成功' },
  ])
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false
  if (!message.type.startsWith('deskpet:')) return false

  if (message.type === 'deskpet:chat') {
    handleChat(message).then(sendResponse)
    return true
  }
  if (message.type === 'deskpet:test-ai') {
    handleTestAi(message).then(sendResponse)
    return true
  }
  if (message.type === 'deskpet:open-options') {
    chrome.tabs
      .create({ url: chrome.runtime.getURL(DESKPET_OPTIONS_PAGE) })
      .then(
        () => sendResponse({ ok: true }),
        (err) =>
          sendResponse({ ok: false, error: err?.message || String(err) }),
      )
    return true
  }
  return false
})
