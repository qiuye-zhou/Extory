/* global chrome */
/**
 * deskpet content script
 *
 * 在网页中渲染悬浮桌宠：
 * - Shadow DOM 隔离页面样式，使用 adoptedStyleSheets 规避严格 CSP
 * - 支持拖拽、点击打开对话面板、AI 对话（经 background 代理请求）
 * - 实时响应存储设置：开关、站点白/黑名单、形象、尺寸、透明度、位置等
 */

;(() => {
  // 重复注入时先清理旧实例
  if (typeof globalThis.__extoryDeskpetCleanup === 'function') {
    try {
      globalThis.__extoryDeskpetCleanup()
    } catch {
      // ignore
    }
  }

  const ENABLED_KEY = 'deskpet:enabled'
  const SETTINGS_KEY = 'deskpet:settings'
  const POSITION_KEY = 'deskpet:position'

  const HOST_ATTR = 'data-extory-deskpet-host'
  const CAPTURE_ATTR = 'data-extory-capture'
  const LIVE2D_CHANNEL = 'extory-deskpet-live2d'
  const LIVE2D_PAGE = 'dist/live2d/index.html'
  const DEFAULT_NAME = 'Live2D 桌宠'
  const MIN_SIZE_PX = 48
  const MAX_SIZE_PX = 512
  const DEFAULT_SIZE_PX = 144
  const LEGACY_SIZE_PX = { sm: 96, md: 144, lg: 208, xl: 288, xxl: 384 }

  const DEFAULT_SETTINGS = {
    name: '',
    live2dModel: 'hiyori',
    sizePx: DEFAULT_SIZE_PX,
    opacity: 1,
    allowDrag: true,
    allowIdle: true,
    allowBubble: true,
    hideOnCapture: true,
    siteMode: 'all',
    sites: [],
  }
  const DEFAULT_POSITION = { right: 24, bottom: 24 }

  const state = {
    enabled: false,
    settings: { ...DEFAULT_SETTINGS },
    position: { ...DEFAULT_POSITION },
    chatOpen: false,
    sending: false,
    messages: [],
    live2dError: '',
  }

  let host = null
  let shadow = null
  let rootEl = null
  let petEl = null
  let bubbleEl = null
  let panelEl = null
  let live2dFrame = null
  let live2dReady = false
  let live2dLoadTimer = null
  let lastPointerSentAt = 0
  let nameEl = null
  let messagesEl = null
  let inputEl = null
  let sendBtnEl = null
  let formEl = null
  let closeBtnEl = null
  let settingsBtnEl = null
  let bubbleTimer = null
  let ignoreClickUntil = 0
  let dragState = null
  let storageListener = null
  let fullscreenListener = null
  let visibilityListener = null
  let captureObserver = null

  // ---- 基础工具 ----

  function normalizeSites(raw) {
    if (!Array.isArray(raw)) return []
    const seen = new Set()
    const out = []
    for (const item of raw) {
      if (typeof item !== 'string') continue
      const value = item.trim().toLowerCase()
      if (!value || seen.has(value)) continue
      seen.add(value)
      out.push(value)
    }
    return out
  }

  function normalizeName(source) {
    if (typeof source.name === 'string' && source.name.trim()) {
      return source.name.trim().slice(0, 20)
    }
    // 兼容旧版 variantNames.live2d
    const legacy = source.variantNames
    if (legacy && typeof legacy === 'object') {
      const live2d = legacy.live2d
      if (typeof live2d === 'string' && live2d.trim()) {
        return live2d.trim().slice(0, 20)
      }
    }
    return ''
  }

  function normalizeSettings(raw) {
    const source = raw && typeof raw === 'object' ? raw : {}
    const legacySizePx =
      typeof source.size === 'string' && source.size in LEGACY_SIZE_PX
        ? LEGACY_SIZE_PX[source.size]
        : DEFAULT_SIZE_PX
    const sizeNum = Number(source.sizePx)
    const sizePx = Number.isFinite(sizeNum)
      ? Math.round(
          Math.max(MIN_SIZE_PX, Math.min(MAX_SIZE_PX, sizeNum)),
        )
      : legacySizePx
    const siteMode =
      source.siteMode === 'allow' || source.siteMode === 'block'
        ? source.siteMode
        : 'all'
    const opacityNum = Number(source.opacity)
    const opacity = Number.isFinite(opacityNum)
      ? Math.max(0.3, Math.min(1, opacityNum))
      : DEFAULT_SETTINGS.opacity
    const live2dModel =
      typeof source.live2dModel === 'string' && source.live2dModel.trim()
        ? source.live2dModel.trim().slice(0, 64)
        : DEFAULT_SETTINGS.live2dModel
    return {
      name: normalizeName(source),
      live2dModel,
      sizePx,
      opacity,
      allowDrag: source.allowDrag !== false,
      allowIdle: source.allowIdle !== false,
      allowBubble: source.allowBubble !== false,
      hideOnCapture: source.hideOnCapture !== false,
      siteMode,
      sites: normalizeSites(source.sites),
    }
  }

  function normalizePosition(raw) {
    const source = raw && typeof raw === 'object' ? raw : {}
    const clamp = (value, fallback) => {
      const num = Number(value)
      if (!Number.isFinite(num)) return fallback
      return Math.max(0, Math.min(4000, Math.round(num)))
    }
    return {
      right: clamp(source.right, DEFAULT_POSITION.right),
      bottom: clamp(source.bottom, DEFAULT_POSITION.bottom),
    }
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(keys, (result) => {
          resolve(result || {})
        })
      } catch {
        resolve({})
      }
    })
  }

  function storageSet(items) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set(items, () => resolve(true))
      } catch {
        resolve(false)
      }
    })
  }

  function sendRuntimeMessage(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message })
            return
          }
          resolve(response || { ok: false, error: '扩展后台无响应' })
        })
      } catch (err) {
        resolve({ ok: false, error: (err && err.message) || String(err) })
      }
    })
  }

  function normalizeRule(rule) {
    return String(rule || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .replace(/^\*\./, '')
      .replace(/^\./, '')
  }

  function hostnameMatches(hostname, rule) {
    if (!rule) return false
    return hostname === rule || hostname.endsWith(`.${rule}`)
  }

  function matchSite(settings) {
    if (settings.siteMode === 'all') return true
    const hostname = (location.hostname || '').toLowerCase()
    const matched = settings.sites.some((site) =>
      hostnameMatches(hostname, normalizeRule(site)),
    )
    return settings.siteMode === 'allow' ? matched : !matched
  }

  function isFullscreen() {
    return Boolean(
      document.fullscreenElement || document.webkitFullscreenElement,
    )
  }

  function isCapturing() {
    return Boolean(
      state.settings.hideOnCapture &&
        document.documentElement.hasAttribute(CAPTURE_ATTR),
    )
  }

  // ---- Shadow DOM 样式 ----

  const PANEL_CSS = `
    :host {
      all: initial;
      --dp-bg: #ffffff;
      --dp-bg-soft: #f3f4f6;
      --dp-fg: #111827;
      --dp-fg-soft: #6b7280;
      --dp-border: rgba(148, 163, 184, 0.35);
      --dp-user-bg: #2563eb;
      --dp-user-fg: #ffffff;
      --dp-assistant-bg: #f3f4f6;
      --dp-assistant-fg: #111827;
      --dp-error-bg: #fef2f2;
      --dp-error-fg: #b91c1c;
      --dp-accent: #2563eb;
    }
    @media (prefers-color-scheme: dark) {
      :host {
        --dp-bg: #1f2937;
        --dp-bg-soft: #111827;
        --dp-fg: #f3f4f6;
        --dp-fg-soft: #9ca3af;
        --dp-border: rgba(75, 85, 99, 0.7);
        --dp-user-bg: #3b82f6;
        --dp-user-fg: #ffffff;
        --dp-assistant-bg: #374151;
        --dp-assistant-fg: #f3f4f6;
        --dp-error-bg: #3f1d1d;
        --dp-error-fg: #fca5a5;
        --dp-accent: #60a5fa;
      }
    }
    .dp-root {
      position: fixed;
      right: 24px;
      bottom: 24px;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
      pointer-events: none;
      font-family:
        'Inter', 'Segoe UI', system-ui, -apple-system, 'PingFang SC',
        'Microsoft YaHei', sans-serif;
      transition: opacity 0.18s ease;
    }
    .dp-root[data-visible='false'] {
      display: none;
    }
    .dp-root * {
      box-sizing: border-box;
    }
    .dp-pet {
      pointer-events: auto;
      position: relative;
      display: block;
      margin: 0;
      padding: 0;
      border: 0;
      background: transparent;
      cursor: grab;
      user-select: none;
      touch-action: none;
      outline: none;
      -webkit-tap-highlight-color: transparent;
      transition: transform 0.16s ease;
    }
    .dp-pet:focus-visible {
      outline: 2px solid var(--dp-accent);
      outline-offset: 4px;
      border-radius: 12px;
    }
    .dp-pet:hover {
      transform: translateY(-2px) scale(1.03);
    }
    .dp-pet:active {
      cursor: grabbing;
    }
    .dp-live2d-frame {
      display: block;
      height: var(--dp-size, 144px);
      width: var(--dp-size, 144px);
      border: 0;
      background: transparent;
      pointer-events: none;
      -webkit-user-drag: none;
      user-select: none;
    }
    .dp-live2d-frame[hidden] {
      display: none;
    }
    @keyframes dp-bob {
      0%,
      100% {
        transform: translateY(0);
      }
      50% {
        transform: translateY(-4px);
      }
    }
    .dp-root[data-idle='true'] .dp-live2d-frame {
      animation: dp-bob 3.2s ease-in-out infinite;
    }
    .dp-bubble {
      pointer-events: none;
      max-width: 220px;
      padding: 7px 11px;
      border-radius: 12px;
      background: var(--dp-bg);
      color: var(--dp-fg);
      border: 1px solid var(--dp-border);
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.16);
      font-size: 12px;
      line-height: 1.45;
    }
    .dp-bubble[hidden] {
      display: none;
    }
    .dp-panel {
      pointer-events: auto;
      width: 304px;
      max-width: calc(100vw - 24px);
      max-height: min(460px, calc(100vh - 160px));
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border-radius: 16px;
      border: 1px solid var(--dp-border);
      background: var(--dp-bg);
      color: var(--dp-fg);
      box-shadow: 0 18px 44px rgba(15, 23, 42, 0.24);
    }
    .dp-panel[hidden] {
      display: none;
    }
    .dp-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-bottom: 1px solid var(--dp-border);
      background: var(--dp-bg-soft);
    }
    .dp-title {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
      line-height: 1.25;
    }
    .dp-name {
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .dp-subtitle {
      font-size: 10px;
      color: var(--dp-fg-soft);
    }
    .dp-icon-btn {
      flex-shrink: 0;
      width: 24px;
      height: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--dp-fg-soft);
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
    }
    .dp-icon-btn:hover {
      background: rgba(148, 163, 184, 0.18);
      color: var(--dp-fg);
    }
    .dp-messages {
      flex: 1;
      min-height: 120px;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 12.5px;
      line-height: 1.5;
    }
    .dp-msg {
      max-width: 88%;
      padding: 7px 10px;
      border-radius: 12px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .dp-msg-user {
      align-self: flex-end;
      background: var(--dp-user-bg);
      color: var(--dp-user-fg);
      border-bottom-right-radius: 4px;
    }
    .dp-msg-assistant {
      align-self: flex-start;
      background: var(--dp-assistant-bg);
      color: var(--dp-assistant-fg);
      border-bottom-left-radius: 4px;
    }
    .dp-msg-error {
      align-self: flex-start;
      background: var(--dp-error-bg);
      color: var(--dp-error-fg);
      border-bottom-left-radius: 4px;
    }
    .dp-msg-pending {
      opacity: 0.7;
      font-style: italic;
    }
    .dp-form {
      display: flex;
      align-items: flex-end;
      gap: 6px;
      padding: 8px 10px 4px;
      border-top: 1px solid var(--dp-border);
    }
    .dp-input {
      flex: 1;
      min-width: 0;
      resize: none;
      max-height: 88px;
      padding: 7px 9px;
      border-radius: 10px;
      border: 1px solid var(--dp-border);
      background: var(--dp-bg-soft);
      color: var(--dp-fg);
      font: inherit;
      font-size: 12.5px;
      line-height: 1.4;
      outline: none;
    }
    .dp-input:focus {
      border-color: var(--dp-accent);
    }
    .dp-send {
      flex-shrink: 0;
      height: 32px;
      padding: 0 12px;
      border: 0;
      border-radius: 10px;
      background: var(--dp-accent);
      color: #fff;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .dp-send:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .dp-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 2px 12px 8px;
      font-size: 10px;
      color: var(--dp-fg-soft);
      gap: 8px;
    }
    .dp-link {
      border: 0;
      background: transparent;
      padding: 0;
      color: var(--dp-accent);
      font: inherit;
      font-size: 10px;
      cursor: pointer;
    }
    .dp-link:hover {
      text-decoration: underline;
    }
    @media (prefers-reduced-motion: reduce) {
      .dp-root[data-idle='true'] .dp-live2d-frame {
        animation: none;
      }
      .dp-pet,
      .dp-root {
        transition: none;
      }
    }
    @media print {
      .dp-root {
        display: none !important;
      }
    }
  `

  function injectStyles(shadowRoot, cssText) {
    try {
      if (
        'adoptedStyleSheets' in Document.prototype &&
        typeof CSSStyleSheet === 'function' &&
        'replaceSync' in CSSStyleSheet.prototype
      ) {
        const sheet = new CSSStyleSheet()
        sheet.replaceSync(cssText)
        shadowRoot.adoptedStyleSheets = [sheet]
        return
      }
    } catch {
      // fallback to <style>
    }
    const style = document.createElement('style')
    style.textContent = cssText
    shadowRoot.appendChild(style)
  }

  // ---- DOM 构建 ----

  function createEl(tag, className, text) {
    const el = document.createElement(tag)
    if (className) el.className = className
    if (text !== undefined) el.textContent = text
    return el
  }

  function createUi() {
    if (host) return
    host = document.createElement('div')
    host.setAttribute(HOST_ATTR, '')
    host.style.cssText =
      'position:fixed !important;inset:0 !important;width:0 !important;height:0 !important;z-index:2147483645 !important;pointer-events:none !important;'
    shadow = host.attachShadow({ mode: 'open' })
    injectStyles(shadow, PANEL_CSS)

    rootEl = createEl('div', 'dp-root')
    rootEl.dataset.visible = 'false'
    rootEl.dataset.idle = String(state.settings.allowIdle)

    // 对话面板
    panelEl = createEl('section', 'dp-panel')
    panelEl.hidden = true
    panelEl.setAttribute('aria-label', '与桌宠对话')

    const headerEl = createEl('header', 'dp-header')
    const titleEl = createEl('div', 'dp-title')
    nameEl = createEl('strong', 'dp-name', DEFAULT_NAME)
    const subtitleEl = createEl('span', 'dp-subtitle', 'AI 桌宠')
    titleEl.append(nameEl, subtitleEl)
    closeBtnEl = createEl('button', 'dp-icon-btn', '×')
    closeBtnEl.type = 'button'
    closeBtnEl.setAttribute('aria-label', '关闭对话')
    closeBtnEl.title = '关闭对话'
    headerEl.append(titleEl, closeBtnEl)

    messagesEl = createEl('div', 'dp-messages')
    messagesEl.setAttribute('role', 'log')
    messagesEl.setAttribute('aria-live', 'polite')

    formEl = createEl('form', 'dp-form')
    inputEl = createEl('textarea', 'dp-input')
    inputEl.rows = 1
    inputEl.placeholder = '说点什么…'
    inputEl.maxLength = 2000
    inputEl.setAttribute('aria-label', '输入对话内容')
    sendBtnEl = createEl('button', 'dp-send', '发送')
    sendBtnEl.type = 'submit'
    formEl.append(inputEl, sendBtnEl)

    const footerEl = createEl('div', 'dp-footer')
    const noteEl = createEl('span', '', '由 AI 驱动，可能产生不准确内容')
    settingsBtnEl = createEl('button', 'dp-link', 'AI 设置')
    settingsBtnEl.type = 'button'
    footerEl.append(noteEl, settingsBtnEl)

    panelEl.append(headerEl, messagesEl, formEl, footerEl)

    // 气泡
    bubbleEl = createEl('div', 'dp-bubble')
    bubbleEl.hidden = true

    // 桌宠本体（用 div + role=button，便于内部承载透明 Live2D iframe）
    petEl = createEl('div', 'dp-pet')
    petEl.setAttribute('role', 'button')
    petEl.tabIndex = 0
    petEl.setAttribute('aria-label', '打开桌宠对话')
    petEl.title = '点击聊天 · 拖动移动'

    rootEl.append(panelEl, bubbleEl, petEl)
    shadow.appendChild(rootEl)
    document.documentElement.appendChild(host)

    bindEvents()
  }

  function bindEvents() {
    petEl.addEventListener('pointerdown', onPetPointerDown)
    petEl.addEventListener('pointermove', onPetPointerMove)
    petEl.addEventListener('pointerup', onPetPointerUp)
    petEl.addEventListener('pointercancel', onPetPointerUp)
    petEl.addEventListener('click', onPetClick)
    petEl.addEventListener('keydown', onPetKeyDown)
    window.addEventListener('message', onLive2dMessage)
    window.addEventListener('pointermove', onLive2dPointerMove, {
      capture: true,
      passive: true,
    })
    closeBtnEl.addEventListener('click', closeChat)
    settingsBtnEl.addEventListener('click', openOptions)
    formEl.addEventListener('submit', onSubmitChat)
    inputEl.addEventListener('keydown', onInputKeydown)
    inputEl.addEventListener('input', autoResizeInput)
  }

  // ---- 拖拽与点击 ----

  function clampPosition() {
    const rect = petEl.getBoundingClientRect()
    const maxRight = Math.max(4, window.innerWidth - rect.width - 4)
    const maxBottom = Math.max(4, window.innerHeight - rect.height - 4)
    state.position = {
      right: Math.max(4, Math.min(maxRight, state.position.right)),
      bottom: Math.max(4, Math.min(maxBottom, state.position.bottom)),
    }
  }

  function onPetPointerDown(event) {
    if (event.button !== 0) return
    if (!state.settings.allowDrag) return
    dragState = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRight: state.position.right,
      startBottom: state.position.bottom,
      moved: false,
    }
    try {
      petEl.setPointerCapture(event.pointerId)
    } catch {
      // ignore
    }
  }

  function onPetPointerMove(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) return
    if (event.buttons === 0) {
      onPetPointerUp(event)
      return
    }
    const dx = event.clientX - dragState.startX
    const dy = event.clientY - dragState.startY
    if (!dragState.moved && Math.hypot(dx, dy) < 4) return
    dragState.moved = true
    const rect = petEl.getBoundingClientRect()
    const maxRight = Math.max(4, window.innerWidth - rect.width - 4)
    const maxBottom = Math.max(4, window.innerHeight - rect.height - 4)
    const nextRight = Math.max(
      4,
      Math.min(maxRight, dragState.startRight - dx),
    )
    const nextBottom = Math.max(
      4,
      Math.min(maxBottom, dragState.startBottom - dy),
    )
    state.position = {
      right: Math.round(nextRight),
      bottom: Math.round(nextBottom),
    }
    applyPosition()
  }

  function onPetPointerUp(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) return
    const moved = dragState.moved
    dragState = null
    try {
      petEl.releasePointerCapture(event.pointerId)
    } catch {
      // ignore
    }
    if (moved) {
      ignoreClickUntil = Date.now() + 350
      void storageSet({ [POSITION_KEY]: { ...state.position } })
    }
  }

  function onPetKeyDown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    if (Date.now() < ignoreClickUntil) return
    activatePet()
  }

  function onPetClick() {
    if (Date.now() < ignoreClickUntil) return
    activatePet()
  }

  function activatePet() {
    triggerLive2dMotion()
    toggleChat()
  }

  // ---- Live2D iframe 桥接 ----

  function getExtensionOrigin() {
    try {
      return new URL(chrome.runtime.getURL('')).origin
    } catch {
      return '*'
    }
  }

  function postLive2d(message) {
    if (!live2dFrame || !live2dFrame.contentWindow) return
    try {
      live2dFrame.contentWindow.postMessage(
        { channel: LIVE2D_CHANNEL, ...message },
        getExtensionOrigin(),
      )
    } catch {
      // ignore
    }
  }

  function clearLive2dLoadTimer() {
    if (live2dLoadTimer) {
      clearTimeout(live2dLoadTimer)
      live2dLoadTimer = null
    }
  }

  function startLive2dLoadTimer() {
    clearLive2dLoadTimer()
    live2dLoadTimer = setTimeout(() => {
      live2dLoadTimer = null
      if (live2dReady || state.live2dError) return
      state.live2dError = '加载超时'
      if (state.settings.allowBubble && state.enabled && matchSite(state.settings)) {
        showBubble('Live2D 加载超时，请检查模型配置')
      }
    }, 12000)
  }

  function ensureLive2dFrame() {
    if (live2dFrame) return live2dFrame
    live2dFrame = createEl('iframe', 'dp-live2d-frame')
    live2dFrame.title = 'Live2D 桌宠'
    live2dFrame.tabIndex = -1
    live2dFrame.setAttribute('aria-hidden', 'true')
    live2dFrame.src = chrome.runtime.getURL(LIVE2D_PAGE)
    petEl.appendChild(live2dFrame)
    if (!live2dReady) startLive2dLoadTimer()
    return live2dFrame
  }

  function onLive2dMessage(event) {
    if (!live2dFrame || event.source !== live2dFrame.contentWindow) return
    const data = event.data
    if (!data || data.channel !== LIVE2D_CHANNEL) return
    if (data.type === 'ready') {
      live2dReady = true
      clearLive2dLoadTimer()
      if (state.live2dError) state.live2dError = ''
      syncLive2dActive()
      applyCharacter()
    } else if (data.type === 'error') {
      live2dReady = false
      clearLive2dLoadTimer()
      state.live2dError =
        typeof data.message === 'string' && data.message
          ? data.message
          : '模型加载失败'
      if (state.settings.allowBubble && state.enabled && matchSite(state.settings)) {
        showBubble('Live2D 加载失败，请检查模型配置或重新选择模型')
      }
    }
  }

  function onLive2dPointerMove(event) {
    if (!live2dFrame || live2dFrame.hidden || !live2dReady) return
    if (state.live2dError) return
    if (document.hidden) return
    const now = performance.now()
    if (now - lastPointerSentAt < 50) return
    lastPointerSentAt = now
    const rect = live2dFrame.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const x = Math.max(
      -1,
      Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1),
    )
    const y = Math.max(
      -1,
      Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1),
    )
    postLive2d({ type: 'pointer', x, y })
  }

  function syncLive2dActive() {
    if (!live2dFrame || !live2dReady) return
    const active =
      state.enabled &&
      !state.live2dError &&
      !live2dFrame.hidden &&
      !document.hidden &&
      matchSite(state.settings) &&
      !isFullscreen() &&
      !isCapturing()
    postLive2d({ type: 'active', active })
  }

  function triggerLive2dMotion(group) {
    if (!live2dFrame || live2dFrame.hidden || !live2dReady) return
    if (state.live2dError) return
    postLive2d({ type: 'motion', group })
  }

  // ---- 对话面板 ----

  function createMessage(role, content, extraClass) {
    const cls =
      role === 'user'
        ? 'dp-msg dp-msg-user'
        : role === 'assistant'
          ? 'dp-msg dp-msg-assistant'
          : 'dp-msg dp-msg-error'
    return createEl('div', extraClass ? `${cls} ${extraClass}` : cls, content)
  }

  function renderMessages() {
    if (!messagesEl) return
    messagesEl.textContent = ''
    for (const msg of state.messages) {
      messagesEl.appendChild(
        createMessage(msg.role, msg.content, msg.error ? 'dp-msg-error' : ''),
      )
    }
    if (state.sending) {
      messagesEl.appendChild(
        createMessage('assistant', '正在思考…', 'dp-msg-pending'),
      )
    }
    messagesEl.scrollTop = messagesEl.scrollHeight
  }

  function getDisplayName() {
    const name =
      typeof state.settings.name === 'string' ? state.settings.name.trim() : ''
    return name || DEFAULT_NAME
  }

  function ensureGreeting() {
    if (state.messages.length) return
    const hour = new Date().getHours()
    const displayName = getDisplayName()
    let greeting = `你好呀，我是${displayName}～今天想聊点什么？`
    if (hour < 6) greeting = '夜深啦，我陪你待一会儿～'
    else if (hour < 12) greeting = `早上好～我是${displayName}，今天也要元气满满！`
    else if (hour < 18) greeting = '下午好～有什么想聊的吗？'
    else greeting = '晚上好～忙完记得休息一下哦。'
    state.messages.push({ role: 'assistant', content: greeting })
    renderMessages()
  }

  function openChat() {
    if (!panelEl) return
    state.chatOpen = true
    panelEl.hidden = false
    hideBubble()
    ensureGreeting()
    setTimeout(() => {
      if (inputEl && state.chatOpen) inputEl.focus()
    }, 0)
  }

  function closeChat() {
    state.chatOpen = false
    if (panelEl) panelEl.hidden = true
  }

  function toggleChat() {
    if (state.chatOpen) closeChat()
    else openChat()
  }

  function autoResizeInput() {
    if (!inputEl) return
    inputEl.style.height = 'auto'
    inputEl.style.height = `${Math.min(inputEl.scrollHeight, 88)}px`
  }

  function onInputKeydown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      closeChat()
      return
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault()
      if (formEl) formEl.requestSubmit()
    }
  }

  function onSubmitChat(event) {
    event.preventDefault()
    const text = (inputEl && inputEl.value.trim()) || ''
    if (!text || state.sending) return
    void sendChatMessage(text)
  }

  async function sendChatMessage(text) {
    inputEl.value = ''
    autoResizeInput()
    state.messages.push({ role: 'user', content: text })
    state.sending = true
    if (sendBtnEl) sendBtnEl.disabled = true
    renderMessages()

    const history = state.messages
      .filter((msg) => !msg.error)
      .slice(-12)
      .map((msg) => ({ role: msg.role, content: msg.content }))

    const response = await sendRuntimeMessage({
      type: 'deskpet:chat',
      messages: history,
    })

    state.sending = false
    if (sendBtnEl) sendBtnEl.disabled = false

    if (response && response.ok && typeof response.reply === 'string') {
      state.messages.push({ role: 'assistant', content: response.reply })
      triggerLive2dMotion()
    } else {
      const errorText = (response && response.error) || '对话失败，请稍后重试'
      state.messages.push({
        role: 'error',
        content: errorText,
        error: true,
      })
    }
    renderMessages()
    if (inputEl && state.chatOpen) inputEl.focus()
  }

  function showBubble(text) {
    if (!bubbleEl || !state.settings.allowBubble) return
    bubbleEl.textContent = text
    bubbleEl.hidden = false
    if (bubbleTimer) clearTimeout(bubbleTimer)
    bubbleTimer = setTimeout(() => {
      bubbleTimer = null
      if (bubbleEl) bubbleEl.hidden = true
    }, 4500)
  }

  function hideBubble() {
    if (bubbleTimer) {
      clearTimeout(bubbleTimer)
      bubbleTimer = null
    }
    if (bubbleEl) bubbleEl.hidden = true
  }

  async function openOptions() {
    const res = await sendRuntimeMessage({ type: 'deskpet:open-options' })
    if (!res || res.ok !== true) {
      // 兜底：直接通过扩展页面地址打开
      try {
        window.open(chrome.runtime.getURL('dist/options/index.html'), '_blank')
      } catch {
        // ignore
      }
    }
  }

  // ---- 状态应用 ----

  function applyPosition() {
    if (!rootEl) return
    rootEl.style.right = `${state.position.right}px`
    rootEl.style.bottom = `${state.position.bottom}px`
  }

  function applyVisibility() {
    if (!rootEl) return false
    const visible =
      state.enabled &&
      matchSite(state.settings) &&
      !isFullscreen() &&
      !isCapturing()
    rootEl.dataset.visible = visible ? 'true' : 'false'
    if (!visible) {
      hideBubble()
      closeChat()
    }
    syncLive2dActive()
    return visible
  }

  function applyCharacter() {
    ensureLive2dFrame()
    if (live2dFrame) live2dFrame.hidden = false
    const name = getDisplayName()
    if (nameEl) nameEl.textContent = name
    if (petEl) petEl.setAttribute('aria-label', `与${name}对话`)
    syncLive2dActive()
  }

  function showGreetingBubble() {
    if (!state.settings.allowBubble || state.chatOpen) return
    const hour = new Date().getHours()
    const text =
      hour < 6
        ? '睡不着吗？点我聊聊天～'
        : hour < 12
          ? '早上好！点我聊天吧～'
          : hour < 18
            ? '下午好～点我聊聊天吧'
            : '晚上好～点我聊聊天吧'
    showBubble(text)
  }

  function applyState() {
    if (!rootEl) return
    rootEl.style.setProperty('--dp-size', `${state.settings.sizePx}px`)
    rootEl.dataset.idle = String(state.settings.allowIdle)
    rootEl.style.opacity = String(state.settings.opacity)
    if (!state.settings.allowBubble) hideBubble()
    applyPosition()
    const visible = applyVisibility()
    if (visible) applyCharacter()
  }

  // ---- 存储监听与初始化 ----

  function onStorageChanged(changes, areaName) {
    if (areaName !== 'local') return
    let changed = false
    let justEnabled = false
    if (ENABLED_KEY in changes) {
      const nextEnabled = changes[ENABLED_KEY].newValue === true
      justEnabled = nextEnabled && !state.enabled
      state.enabled = nextEnabled
      changed = true
    }
    if (SETTINGS_KEY in changes) {
      const prevModel = state.settings.live2dModel
      state.settings = normalizeSettings(changes[SETTINGS_KEY].newValue)
      if (state.settings.live2dModel !== prevModel) {
        // 切换模型时重置 iframe 以重新加载
        state.live2dError = ''
        live2dReady = false
        if (live2dFrame) {
          live2dFrame.src = chrome.runtime.getURL(LIVE2D_PAGE)
        }
        startLive2dLoadTimer()
      }
      changed = true
    }
    if (POSITION_KEY in changes) {
      state.position = normalizePosition(changes[POSITION_KEY].newValue)
      changed = true
    }
    if (changed) {
      applyState()
      if (justEnabled) setTimeout(showGreetingBubble, 700)
    }
  }

  async function init() {
    createUi()
    const stored = await storageGet([ENABLED_KEY, SETTINGS_KEY, POSITION_KEY])
    state.enabled = stored[ENABLED_KEY] === true
    state.settings = normalizeSettings(stored[SETTINGS_KEY])
    state.position = normalizePosition(stored[POSITION_KEY])

    storageListener = onStorageChanged
    try {
      chrome.storage.onChanged.addListener(storageListener)
    } catch {
      // ignore
    }

    fullscreenListener = () => applyVisibility()
    document.addEventListener('fullscreenchange', fullscreenListener)
    document.addEventListener('webkitfullscreenchange', fullscreenListener)

    visibilityListener = () => {
      if (document.hidden) hideBubble()
      syncLive2dActive()
    }
    document.addEventListener('visibilitychange', visibilityListener)

    captureObserver = new MutationObserver(() => applyVisibility())
    captureObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [CAPTURE_ATTR],
    })

    applyState()

    // 首次显示时如果页面可见，给一个招呼气泡
    if (state.enabled && matchSite(state.settings)) {
      setTimeout(showGreetingBubble, 1200)
    }
  }

  function cleanup() {
    try {
      if (storageListener) {
        chrome.storage.onChanged.removeListener(storageListener)
      }
    } catch {
      // ignore
    }
    if (fullscreenListener) {
      document.removeEventListener('fullscreenchange', fullscreenListener)
      document.removeEventListener('webkitfullscreenchange', fullscreenListener)
    }
    if (visibilityListener) {
      document.removeEventListener('visibilitychange', visibilityListener)
    }
    if (captureObserver) {
      captureObserver.disconnect()
      captureObserver = null
    }
    if (bubbleTimer) {
      clearTimeout(bubbleTimer)
      bubbleTimer = null
    }
    clearLive2dLoadTimer()
    window.removeEventListener('message', onLive2dMessage)
    window.removeEventListener('pointermove', onLive2dPointerMove, true)
    if (host && host.parentNode) host.parentNode.removeChild(host)
    host = null
    shadow = null
    rootEl = null
    live2dFrame = null
    live2dReady = false
  }

  globalThis.__extoryDeskpetCleanup = cleanup

  window.addEventListener('resize', () => {
    if (!rootEl) return
    clampPosition()
    applyPosition()
  })

  void init()
})()
