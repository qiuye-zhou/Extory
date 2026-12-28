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
  const CUSTOM_IMAGE_KEY = 'deskpet:custom-image'

  const HOST_ATTR = 'data-extory-deskpet-host'
  const CAPTURE_ATTR = 'data-extory-capture'
  const SIZE_PX = { sm: 72, md: 96, lg: 128 }
  const VARIANT_NAMES = {
    chibi: '大飞鱼·Q版',
    mature: '大飞鱼·成熟版',
    custom: '自定义形象',
  }

  const DEFAULT_SETTINGS = {
    variantNames: { chibi: '', mature: '', custom: '' },
    variant: 'chibi',
    size: 'md',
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
    settings: {
      ...DEFAULT_SETTINGS,
      variantNames: { ...DEFAULT_SETTINGS.variantNames },
    },
    position: { ...DEFAULT_POSITION },
    customImage: null,
    chatOpen: false,
    sending: false,
    messages: [],
  }

  let host = null
  let shadow = null
  let rootEl = null
  let petEl = null
  let spriteEl = null
  let bubbleEl = null
  let panelEl = null
  let avatarEl = null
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

  function normalizeSettings(raw) {
    const source = raw && typeof raw === 'object' ? raw : {}
    const variant =
      source.variant === 'mature' || source.variant === 'custom'
        ? source.variant
        : 'chibi'
    const size =
      source.size === 'sm' || source.size === 'lg' ? source.size : 'md'
    const siteMode =
      source.siteMode === 'allow' || source.siteMode === 'block'
        ? source.siteMode
        : 'all'
    const opacityNum = Number(source.opacity)
    const opacity = Number.isFinite(opacityNum)
      ? Math.max(0.3, Math.min(1, opacityNum))
      : DEFAULT_SETTINGS.opacity
    const namesSource =
      source.variantNames && typeof source.variantNames === 'object'
        ? source.variantNames
        : null
    const pickName = (key) =>
      namesSource && typeof namesSource[key] === 'string'
        ? namesSource[key].trim().slice(0, 20)
        : ''
    const variantNames = {
      chibi: pickName('chibi'),
      mature: pickName('mature'),
      custom: pickName('custom'),
    }
    // 兼容旧版单一全局 name：迁移到当前选中形象
    if (!namesSource && typeof source.name === 'string' && source.name.trim()) {
      variantNames[variant] = source.name.trim().slice(0, 20)
    }
    return {
      variantNames,
      variant,
      size,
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

  function getCharacterUrls(variant) {
    if (variant === 'custom' && state.customImage) {
      return { front: state.customImage, avatar: state.customImage }
    }
    const v = variant === 'mature' ? 'mature' : 'chibi'
    return {
      front: chrome.runtime.getURL(
        `assets/characters/dafeiyu/${v}-front.png`,
      ),
      avatar: chrome.runtime.getURL(
        `assets/characters/dafeiyu/${v}-avatar.png`,
      ),
    }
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
      filter: drop-shadow(0 8px 14px rgba(15, 23, 42, 0.28));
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
    .dp-sprite {
      display: block;
      height: 96px;
      width: auto;
      max-width: none;
      pointer-events: none;
      -webkit-user-drag: none;
      user-select: none;
    }
    .dp-root[data-size='sm'] .dp-sprite {
      height: 72px;
    }
    .dp-root[data-size='lg'] .dp-sprite {
      height: 128px;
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
    .dp-root[data-idle='true'] .dp-sprite {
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
    .dp-avatar {
      width: 28px;
      height: 28px;
      border-radius: 999px;
      object-fit: cover;
      flex-shrink: 0;
      border: 1px solid var(--dp-border);
      background: var(--dp-bg);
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
      .dp-root[data-idle='true'] .dp-sprite {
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
    rootEl.dataset.size = state.settings.size
    rootEl.dataset.idle = String(state.settings.allowIdle)

    // 对话面板
    panelEl = createEl('section', 'dp-panel')
    panelEl.hidden = true
    panelEl.setAttribute('aria-label', '与桌宠对话')

    const headerEl = createEl('header', 'dp-header')
    avatarEl = createEl('img', 'dp-avatar')
    avatarEl.alt = ''
    avatarEl.draggable = false
    const titleEl = createEl('div', 'dp-title')
    nameEl = createEl('strong', 'dp-name', '大飞鱼')
    const subtitleEl = createEl('span', 'dp-subtitle', 'AI 桌宠')
    titleEl.append(nameEl, subtitleEl)
    closeBtnEl = createEl('button', 'dp-icon-btn', '×')
    closeBtnEl.type = 'button'
    closeBtnEl.setAttribute('aria-label', '关闭对话')
    closeBtnEl.title = '关闭对话'
    headerEl.append(avatarEl, titleEl, closeBtnEl)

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

    // 桌宠本体
    petEl = createEl('button', 'dp-pet')
    petEl.type = 'button'
    petEl.setAttribute('aria-label', '打开桌宠对话')
    petEl.title = '点击聊天 · 拖动移动'
    spriteEl = createEl('img', 'dp-sprite')
    spriteEl.alt = '大飞鱼桌宠'
    spriteEl.draggable = false
    petEl.appendChild(spriteEl)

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

  function onPetClick() {
    if (Date.now() < ignoreClickUntil) return
    toggleChat()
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
    const variant =
      state.settings.variant === 'custom' && !state.customImage
        ? 'chibi'
        : state.settings.variant
    const names = state.settings.variantNames
    const customName = names && typeof names[variant] === 'string' ? names[variant].trim() : ''
    return customName || VARIANT_NAMES[variant] || VARIANT_NAMES.chibi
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
    return visible
  }

  function applyCharacter() {
    if (!spriteEl || !avatarEl) return
    const asset = state.settings.variant
    const urls = getCharacterUrls(asset)
    if (spriteEl.getAttribute('src') !== urls.front) {
      spriteEl.src = urls.front
    }
    if (avatarEl.getAttribute('src') !== urls.avatar) {
      avatarEl.src = urls.avatar
    }
    const name = getDisplayName()
    if (nameEl) nameEl.textContent = name
    petEl.setAttribute('aria-label', `与${name}对话`)
    spriteEl.alt = `${name}桌宠`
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
    rootEl.dataset.size = state.settings.size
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
      state.settings = normalizeSettings(changes[SETTINGS_KEY].newValue)
      changed = true
    }
    if (POSITION_KEY in changes) {
      state.position = normalizePosition(changes[POSITION_KEY].newValue)
      changed = true
    }
    if (CUSTOM_IMAGE_KEY in changes) {
      const value = changes[CUSTOM_IMAGE_KEY].newValue
      state.customImage = typeof value === 'string' && value ? value : null
      changed = true
    }
    if (changed) {
      applyState()
      if (justEnabled) setTimeout(showGreetingBubble, 700)
    }
  }

  async function init() {
    createUi()
    const stored = await storageGet([
      ENABLED_KEY,
      SETTINGS_KEY,
      POSITION_KEY,
      CUSTOM_IMAGE_KEY,
    ])
    state.enabled = stored[ENABLED_KEY] === true
    state.settings = normalizeSettings(stored[SETTINGS_KEY])
    state.position = normalizePosition(stored[POSITION_KEY])
    const customImage = stored[CUSTOM_IMAGE_KEY]
    state.customImage =
      typeof customImage === 'string' && customImage ? customImage : null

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
    if (host && host.parentNode) host.parentNode.removeChild(host)
    host = null
    shadow = null
    rootEl = null
  }

  globalThis.__extoryDeskpetCleanup = cleanup

  window.addEventListener('resize', () => {
    if (!rootEl) return
    clampPosition()
    applyPosition()
  })

  void init()
})()
