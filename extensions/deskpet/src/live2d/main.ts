import { ShaderSystem } from '@pixi/core'
import { install as installUnsafeEval } from '@pixi/unsafe-eval'
import * as PIXI from 'pixi.js'
import type { Live2DModel as Live2DModelInstance } from 'pixi-live2d-display/cubism4'
import webExtensionPolyfill from 'webextension-polyfill'
import {
  DESKPET_SETTINGS_KEY,
  getDeskpetSettings,
  normalizeDeskpetSettings,
} from '@extory/shared'

/**
 * Live2D 桌宠渲染页（由 content script 以透明 iframe 嵌入网页）
 *
 * 职责：
 * - 从 assets/live2d/models/models.json 读取模型清单并加载 .model3.json
 * - 用 PixiJS + pixi-live2d-display 在透明 WebGL Canvas 上渲染模型
 * - 通过 postMessage 接收父页面指令：启停、视线跟随、动作触发
 */

interface Live2DModelEntry {
  id: string
  name: string
  model: string
}

const CHANNEL = 'extory-deskpet-live2d'
const CORE_PATH = 'assets/live2d/core/live2dcubismcore.min.js'
const MODELS_MANIFEST_PATH = 'assets/live2d/models/models.json'
const MODELS_BASE_PATH = 'assets/live2d/models/'

const browser = webExtensionPolyfill

let app: PIXI.Application | null = null
let model: Live2DModelInstance | null = null
let models: Live2DModelEntry[] = []
let active = true
let currentModelId = ''
let loadToken = 0
let coreLoaded = false

function post(type: string, payload: Record<string, unknown> = {}) {
  try {
    window.parent.postMessage({ channel: CHANNEL, type, ...payload }, '*')
  } catch {
    // ignore
  }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Cubism Core 加载失败'))
    document.head.appendChild(script)
  })
}

async function loadModelsManifest(): Promise<Live2DModelEntry[]> {
  const response = await fetch(browser.runtime.getURL(MODELS_MANIFEST_PATH))
  if (!response.ok) throw new Error('Live2D 模型清单加载失败')
  const data = (await response.json()) as { models?: unknown }
  if (!Array.isArray(data.models)) return []
  const list: Live2DModelEntry[] = []
  for (const item of data.models) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    if (typeof raw.id !== 'string' || !raw.id.trim()) continue
    if (typeof raw.model !== 'string' || !raw.model.trim()) continue
    list.push({
      id: raw.id.trim(),
      name:
        typeof raw.name === 'string' && raw.name.trim()
          ? raw.name.trim()
          : raw.id.trim(),
      model: raw.model.trim().replace(/^\/+/, ''),
    })
  }
  return list
}

function pickModel(modelId: string): Live2DModelEntry | null {
  if (!models.length) return null
  return (
    models.find((item) => item.id === modelId) ||
    models.find((item) => item.id === 'hiyori') ||
    models[0]
  )
}

function createApp() {
  const canvas = document.getElementById('canvas') as HTMLCanvasElement | null
  if (!canvas) throw new Error('找不到渲染画布')
  app = new PIXI.Application({
    view: canvas,
    width: Math.max(1, window.innerWidth),
    height: Math.max(1, window.innerHeight),
    backgroundAlpha: 0,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    sharedTicker: true,
  })
  if (!active) app.ticker.stop()
}

function fitModel() {
  if (!app || !model) return
  const width = Math.max(1, app.screen.width)
  const height = Math.max(1, app.screen.height)
  const naturalWidth = Math.max(1, model.internalModel.width || 1)
  const naturalHeight = Math.max(1, model.internalModel.height || 1)
  const scale = Math.min(width / naturalWidth, height / naturalHeight) * 0.98
  model.anchor.set(0.5, 0.5)
  model.scale.set(scale)
  model.x = width / 2
  model.y = height / 2
}

function resize() {
  if (!app) return
  app.renderer.resize(
    Math.max(1, window.innerWidth),
    Math.max(1, window.innerHeight),
  )
  fitModel()
}

async function loadModel(entry: Live2DModelEntry) {
  if (!app) return
  const token = ++loadToken
  try {
    if (!coreLoaded) {
      await loadScript(browser.runtime.getURL(CORE_PATH))
      coreLoaded = true
      ;(window as unknown as { PIXI: typeof PIXI }).PIXI = PIXI
    }
    const { Live2DModel } = await import('pixi-live2d-display/cubism4')
    const modelUrl = browser.runtime.getURL(`${MODELS_BASE_PATH}${entry.model}`)
    const next = await Live2DModel.from(modelUrl, {
      autoInteract: false,
      autoUpdate: true,
    })
    if (token !== loadToken) {
      next.destroy()
      return
    }
    if (model) {
      app.stage.removeChild(model)
      model.destroy()
    }
    model = next
    model.autoInteract = false
    app.stage.addChild(model)
    fitModel()
    currentModelId = entry.id
    post('ready', { modelId: entry.id })
  } catch (error) {
    if (token !== loadToken) return
    post('error', { message: errorMessage(error) })
  }
}

function handleParentMessage(event: MessageEvent) {
  if (event.source !== window.parent) return
  const data = event.data as Record<string, unknown> | null
  if (!data || data.channel !== CHANNEL) return

  if (data.type === 'active') {
    active = data.active === true
    if (app) {
      if (active) app.ticker.start()
      else app.ticker.stop()
    }
  } else if (data.type === 'pointer') {
    if (!model || !app) return
    const px =
      typeof data.x === 'number' ? Math.max(-1, Math.min(1, data.x)) : 0
    const py =
      typeof data.y === 'number' ? Math.max(-1, Math.min(1, data.y)) : 0
    model.focus(
      ((px + 1) / 2) * app.screen.width,
      ((py + 1) / 2) * app.screen.height,
    )
  } else if (data.type === 'motion') {
    if (!model) return
    const group = typeof data.group === 'string' ? data.group : ''
    if (group) {
      void model.motion(group)
      return
    }
    const manager = model.internalModel.motionManager as unknown as {
      definitions?: Record<string, unknown[]>
    }
    const groups = Object.keys(manager?.definitions || {}).filter(
      (name) => name.toLowerCase() !== 'idle',
    )
    if (groups.length) void model.motion(groups[0])
  }
}

function handleStorageChange(changes: Record<string, unknown>, areaName: string) {
  if (areaName !== 'local' || !(DESKPET_SETTINGS_KEY in changes)) return
  const change = changes[DESKPET_SETTINGS_KEY] as { newValue?: unknown } | undefined
  const settings = normalizeDeskpetSettings(change?.newValue)
  const entry = pickModel(settings.live2dModel)
  if (!entry) return
  if (entry.id === currentModelId && model) return
  void loadModel(entry)
}

async function bootstrap() {
  try {
    // MV3 扩展页 CSP 禁止 unsafe-eval，使用 @pixi/unsafe-eval 提供无 eval 的着色器实现
    installUnsafeEval({ ShaderSystem })
    createApp()
    window.addEventListener('resize', resize)
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => resize())
      observer.observe(document.documentElement)
    }
    window.addEventListener('message', handleParentMessage)
    browser.storage.onChanged.addListener(handleStorageChange)

    const settings = await getDeskpetSettings()
    models = await loadModelsManifest()
    if (!models.length) {
      throw new Error('未找到 Live2D 模型，请检查 assets/live2d/models/models.json')
    }
    const entry = pickModel(settings.live2dModel)
    if (!entry) throw new Error('未找到可用的 Live2D 模型')
    await loadModel(entry)
  } catch (error) {
    post('error', { message: errorMessage(error) })
  }
}

void bootstrap()
