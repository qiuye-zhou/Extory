/* global chrome */
// qiuyetab 后台：为页面代理 favicon / 搜索建议请求
//
// 安全策略：
// - 仅允许 http/https
// - 拒绝内网 / 回环 / 链路本地 / 云元数据地址，避免被用作 SSRF 跳板
// - 单次响应上限 2MB，整体请求 10s 超时
// - 每个标签页 500ms 内最多一次请求

const RATE_LIMIT_MS = 500
const STALE_AFTER_MS = 10 * 60 * 1000
const MAX_SIZE = 2 * 1024 * 1024
const REQUEST_TIMEOUT_MS = 10_000

const lastFetchTime = new Map()
let requestCount = 0

// MV3 service worker 会被回收，懒清理比 setInterval 更可靠
function pruneRateLimit(now) {
  requestCount += 1
  if (requestCount % 50 !== 0 && lastFetchTime.size < 100) return
  for (const [key, time] of lastFetchTime) {
    if (now - time > STALE_AFTER_MS) lastFetchTime.delete(key)
  }
}

const BLOCKED_HOST_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/i,
  /^\[?::\]?$/i,
  /^\[?f[cd][0-9a-f]{2}:/i, // IPv6 ULA
  /^\[?fe80:/i, // IPv6 link-local
  /^10\./,
  /^127\./,
  /^169\.254\./, // link-local（含云元数据）
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // CGNAT 100.64.0.0/10
]

function isBlockedHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (!host) return true
  if (host === 'metadata.google.internal') return true
  return BLOCKED_HOST_PATTERNS.some((pattern) => pattern.test(host))
}

async function readLimitedText(response) {
  const contentLength = response.headers.get('content-length')
  if (contentLength) {
    const size = Number.parseInt(contentLength, 10)
    if (Number.isFinite(size) && size > MAX_SIZE) {
      throw new Error('响应体过大')
    }
  }

  const reader = response.body?.getReader()
  if (!reader) {
    const text = await response.text()
    if (text.length > MAX_SIZE) throw new Error('响应体过大')
    return text
  }

  const chunks = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.byteLength
    if (received > MAX_SIZE) {
      await reader.cancel()
      throw new Error('响应体过大')
    }
    chunks.push(value)
  }

  const merged = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(merged)
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'fetch-url') return false

  const senderId = sender.tab?.id ?? sender.id ?? 'unknown'
  const now = Date.now()
  pruneRateLimit(now)

  const lastTime = lastFetchTime.get(senderId) ?? 0
  if (now - lastTime < RATE_LIMIT_MS) {
    sendResponse({ ok: false, error: '请求过于频繁' })
    return false
  }
  lastFetchTime.set(senderId, now)

  let url
  try {
    url = new URL(message.url)
  } catch {
    sendResponse({ ok: false, error: '无效的 URL' })
    return false
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    sendResponse({ ok: false, error: '不允许的协议' })
    return false
  }
  // 拒绝带内嵌凭据的 URL，避免把账号信息转发到第三方
  if (url.username || url.password) {
    sendResponse({ ok: false, error: '不允许带凭据的地址' })
    return false
  }
  if (isBlockedHost(url.hostname)) {
    sendResponse({ ok: false, error: '不允许访问内网地址' })
    return false
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  fetch(url.href, { credentials: 'omit', signal: controller.signal })
    .then(async (res) => {
      const text = await readLimitedText(res)
      sendResponse({ ok: res.ok, status: res.status, text })
    })
    .catch((err) => {
      sendResponse({
        ok: false,
        error:
          err?.name === 'AbortError' ? '请求超时' : err?.message || '请求失败',
      })
    })
    .finally(() => clearTimeout(timer))

  return true // 保持消息通道开放以等待异步响应
})

// ---- 自定义新标签页（可运行时开关）----
// 不使用 manifest 的 chrome_url_overrides：它是静态配置，无法在运行时关闭。
// 改为监听新标签页创建事件，在设置开启时把浏览器默认新标签页替换为扩展页面。
const NEWTAB_ENABLED_KEY = 'newtab:enabled'
const NEWTAB_PAGE = 'dist/newtab/index.html'
const BROWSER_NEWTAB_URL_RE =
  /^(?:(?:chrome|edge|brave|opera|vivaldi):\/\/newtab\/?|chrome-search:\/\/local-ntp\/.*|about:newtab\/?)$/i

let newtabEnabledCache = null

function isBrowserNewTabUrl(url) {
  return typeof url === 'string' && BROWSER_NEWTAB_URL_RE.test(url)
}

async function isNewTabEnabled() {
  if (newtabEnabledCache !== null) return newtabEnabledCache
  try {
    const stored = await chrome.storage.local.get(NEWTAB_ENABLED_KEY)
    newtabEnabledCache = stored[NEWTAB_ENABLED_KEY] !== false
  } catch {
    newtabEnabledCache = true
  }
  return newtabEnabledCache
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !(NEWTAB_ENABLED_KEY in changes)) return
  newtabEnabledCache = changes[NEWTAB_ENABLED_KEY].newValue !== false
})

chrome.tabs.onCreated.addListener(async (tab) => {
  if (!tab || typeof tab.id !== 'number') return
  const url = tab.pendingUrl || tab.url || ''
  if (!isBrowserNewTabUrl(url)) return
  if (!(await isNewTabEnabled())) return

  try {
    await chrome.tabs.update(tab.id, {
      url: chrome.runtime.getURL(NEWTAB_PAGE),
    })
  } catch (err) {
    console.warn('[qiuyetab] 打开自定义新标签页失败:', err)
  }
})
