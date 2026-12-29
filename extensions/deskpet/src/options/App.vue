<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import webExtensionPolyfill from 'webextension-polyfill'
import {
  DEFAULT_DESKPET_AI_CONFIG,
  DEFAULT_DESKPET_NAME,
  DEFAULT_DESKPET_POSITION,
  DEFAULT_DESKPET_SETTINGS,
  DESKPET_SIZE_PX,
  getDeskpetAiConfig,
  getDeskpetEnabled,
  getDeskpetSettings,
  setDeskpetAiConfig,
  setDeskpetEnabled,
  setDeskpetPosition,
  setDeskpetSettings,
  type DeskpetAiConfig,
  type DeskpetSettings,
  type DeskpetSiteMode,
  type DeskpetSize,
} from '@extory/shared'
import { useTheme } from '@extory/shared/theme'
import ThemeToggle from '@extory/shared/ui/ThemeToggle.vue'
import logoMark from '@/assets/logo-mark.png'

interface ChatTestResponse {
  ok?: boolean
  reply?: string
  error?: string
}

interface Live2dModelEntry {
  id: string
  name: string
  model: string
}

const browser = webExtensionPolyfill
const { initTheme, disposeTheme } = useTheme()

const enabled = ref(false)
const settings = ref<DeskpetSettings>({ ...DEFAULT_DESKPET_SETTINGS })
const sitesText = ref('')
const aiForm = ref<DeskpetAiConfig>({ ...DEFAULT_DESKPET_AI_CONFIG })

const loading = ref(true)
const showApiKey = ref(false)
const aiSaving = ref(false)
const aiTesting = ref(false)
const aiResult = ref<{ ok: boolean; message: string } | null>(null)
const live2dModels = ref<Live2dModelEntry[]>([])
const live2dModelsError = ref('')
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined

const SITE_MODES: {
  id: DeskpetSiteMode
  label: string
  desc: string
}[] = [
  { id: 'all', label: '所有网页', desc: '在所有可注入的网页显示桌宠' },
  { id: 'allow', label: '仅白名单', desc: '只在下方列出的网站显示' },
  { id: 'block', label: '黑名单', desc: '在下方列出的网站不显示' },
]

const SIZES: { id: DeskpetSize; label: string }[] = [
  { id: 'sm', label: '小' },
  { id: 'md', label: '中' },
  { id: 'lg', label: '大' },
  { id: 'xl', label: '特大' },
  { id: 'xxl', label: '超大' },
]

const sitePlaceholder = computed(() =>
  settings.value.siteMode === 'allow'
    ? '例如：\nexample.com\n*.github.com'
    : '例如：\nmail.google.com\n*.example.com',
)

function showToast(message: string) {
  toast.value = message
  if (toastTimer !== undefined) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
    toastTimer = undefined
  }, 2600)
}

async function persistSettings() {
  try {
    const normalized = { ...settings.value }
    await setDeskpetSettings(normalized)
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存设置失败')
  }
}

function sanitizeName(value: string) {
  return value.trim().slice(0, 20)
}

async function saveName() {
  const value = sanitizeName(settings.value.name || '')
  settings.value.name = value
  await persistSettings()
  showToast(value ? '桌宠名字已保存' : `已恢复默认名称「${DEFAULT_DESKPET_NAME}」`)
}

async function toggleEnabled() {
  const next = !enabled.value
  try {
    await setDeskpetEnabled(next)
    enabled.value = next
    showToast(next ? '已开启桌宠' : '已关闭桌宠')
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存失败')
  }
}

async function loadLive2dModels() {
  try {
    const url = browser.runtime.getURL('assets/live2d/models/models.json')
    const response = await fetch(url)
    if (!response.ok) throw new Error('模型清单加载失败')
    const data = (await response.json()) as { models?: unknown }
    const list: Live2dModelEntry[] = []
    if (Array.isArray(data.models)) {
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
          model: raw.model.trim(),
        })
      }
    }
    live2dModels.value = list
    live2dModelsError.value = list.length ? '' : '模型清单为空'
    if (
      list.length &&
      !list.some((item) => item.id === settings.value.live2dModel)
    ) {
      settings.value.live2dModel = list[0].id
      await persistSettings()
    }
  } catch (err) {
    live2dModelsError.value =
      err instanceof Error ? err.message : '模型清单加载失败'
  }
}

async function saveLive2dModel() {
  await persistSettings()
  showToast('Live2D 模型已切换')
}

async function chooseSize(size: DeskpetSize) {
  if (settings.value.size === size) return
  settings.value.size = size
  await persistSettings()
}

async function changeOpacity(event: Event) {
  const target = event.target as HTMLInputElement
  settings.value.opacity = Number(target.value)
  await persistSettings()
}

async function toggleSetting(
  key: 'allowDrag' | 'allowIdle' | 'allowBubble' | 'hideOnCapture',
) {
  settings.value[key] = !settings.value[key]
  await persistSettings()
}

async function chooseSiteMode(mode: DeskpetSiteMode) {
  if (settings.value.siteMode === mode) return
  settings.value.siteMode = mode
  await persistSettings()
}

function parseSites(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of text.split(/[\n,，;；]+/)) {
    const value = part.trim().toLowerCase()
    if (!value || seen.has(value)) continue
    seen.add(value)
    out.push(value)
  }
  return out
}

async function saveSites() {
  settings.value.sites = parseSites(sitesText.value)
  sitesText.value = settings.value.sites.join('\n')
  await persistSettings()
  showToast('显示范围已保存')
}

async function resetPosition() {
  try {
    await setDeskpetPosition(DEFAULT_DESKPET_POSITION)
    showToast('桌宠位置已重置到右下角')
  } catch (err) {
    showToast(err instanceof Error ? err.message : '重置失败')
  }
}

async function saveAiConfig() {
  if (aiSaving.value) return
  aiSaving.value = true
  aiResult.value = null
  try {
    await setDeskpetAiConfig(aiForm.value)
    const normalized = await getDeskpetAiConfig()
    aiForm.value = normalized
    showToast('AI 配置已保存')
  } catch (err) {
    showToast(err instanceof Error ? err.message : '保存 AI 配置失败')
  } finally {
    aiSaving.value = false
  }
}

async function testAiConnection() {
  if (aiTesting.value) return
  aiTesting.value = true
  aiResult.value = null
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'deskpet:test-ai',
      config: { ...aiForm.value },
    })) as ChatTestResponse | undefined
    if (response?.ok) {
      aiResult.value = {
        ok: true,
        message: `连接成功：${response.reply || '已收到回复'}`,
      }
    } else {
      aiResult.value = {
        ok: false,
        message: response?.error || '连接失败，请检查配置',
      }
    }
  } catch (err) {
    aiResult.value = {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    }
  } finally {
    aiTesting.value = false
  }
}

function resetAiForm() {
  aiForm.value = { ...DEFAULT_DESKPET_AI_CONFIG }
  aiResult.value = null
}

onMounted(async () => {
  initTheme()
  try {
    const [isEnabled, storedSettings, storedAi] = await Promise.all([
      getDeskpetEnabled(),
      getDeskpetSettings(),
      getDeskpetAiConfig(),
    ])
    enabled.value = isEnabled
    settings.value = storedSettings
    sitesText.value = storedSettings.sites.join('\n')
    aiForm.value = storedAi
    await loadLive2dModels()
  } catch (err) {
    console.error(err)
    showToast('读取设置失败')
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
  disposeTheme()
  if (toastTimer !== undefined) clearTimeout(toastTimer)
})
</script>

<template>
  <div
    class="min-h-screen bg-gray-50 text-gray-900 transition-colors dark:bg-gray-950 dark:text-gray-100"
  >
    <div class="mx-auto max-w-3xl px-5 py-8">
      <!-- 顶部 -->
      <header class="mb-6 flex items-center gap-3">
        <img :src="logoMark" alt="Extory" class="h-11 w-11 shrink-0" />
        <div class="min-w-0 flex-1">
          <h1 class="text-lg font-bold tracking-tight">Extory 桌宠设置</h1>
          <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            网页悬浮桌宠 · Live2D 模型渲染 · 支持 OpenAI 兼容接口 AI 对话
          </p>
        </div>
        <ThemeToggle />
      </header>

      <div v-if="loading" class="py-16 text-center text-sm text-gray-400">
        正在加载设置…
      </div>

      <div v-else class="space-y-5">
        <!-- 总开关 -->
        <section
          class="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
        >
          <div>
            <h2 class="text-sm font-semibold">启用桌宠</h2>
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              默认关闭。开启后桌宠会显示在符合条件的网页右下角，可在扩展弹窗快速开关。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            :aria-checked="enabled"
            aria-label="启用桌宠"
            class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
            :class="
              enabled ? 'bg-gray-900 dark:bg-gray-100' : 'bg-gray-300 dark:bg-gray-700'
            "
            @click="toggleEnabled"
          >
            <span
              class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all dark:bg-gray-900"
              :class="enabled ? 'left-[22px]' : 'left-0.5'"
            />
          </button>
        </section>

        <!-- 形象 -->
        <section
          class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
        >
          <h2 class="text-sm font-semibold">桌宠形象</h2>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            使用 Live2D 模型渲染桌宠，模型由独立 iframe 页面通过 WebGL 绘制。
          </p>

          <div class="mt-4 max-w-sm">
            <label
              class="mb-1.5 block text-xs font-medium"
              for="deskpet-live2d-model"
            >
              Live2D 模型
            </label>
            <select
              id="deskpet-live2d-model"
              v-model="settings.live2dModel"
              class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:focus:border-gray-300"
              @change="saveLive2dModel"
            >
              <option
                v-for="model in live2dModels"
                :key="model.id"
                :value="model.id"
              >
                {{ model.name }}
              </option>
              <option
                v-if="!live2dModels.length"
                :value="settings.live2dModel"
              >
                {{ settings.live2dModel }}
              </option>
            </select>
            <p class="mt-1 text-[11px] text-gray-400">
              模型目录：扩展 assets/live2d/models/，在 models.json 中登记 .model3.json
              即可新增模型；<span v-if="live2dModelsError" class="text-amber-600 dark:text-amber-400">{{ live2dModelsError }}</span>
              <span v-else>由独立 iframe 页面通过 WebGL 渲染</span>
            </p>
          </div>

          <div class="mt-4 max-w-sm">
            <label
              class="mb-1.5 block text-xs font-medium"
              for="deskpet-name"
            >
              桌宠名字
            </label>
            <input
              id="deskpet-name"
              v-model="settings.name"
              type="text"
              maxlength="20"
              :placeholder="`留空则使用默认名称（${DEFAULT_DESKPET_NAME}）`"
              class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:focus:border-gray-300"
              @change="saveName"
            />
            <p class="mt-1 text-[11px] text-gray-400">
              显示在对话面板中；留空恢复默认，最多 20 个字符
            </p>
          </div>
        </section>

        <!-- 外观与行为 -->
        <section
          class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
        >
          <h2 class="text-sm font-semibold">外观与行为</h2>

          <div class="mt-4 space-y-4">
            <div class="flex items-center justify-between gap-4">
              <div>
                <p class="text-xs font-medium">显示尺寸</p>
                <p class="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                  当前高度 {{ DESKPET_SIZE_PX[settings.size] }}px
                </p>
              </div>
              <div
                class="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 dark:border-gray-700 dark:bg-gray-800"
              >
                <button
                  v-for="size in SIZES"
                  :key="size.id"
                  type="button"
                  class="cursor-pointer rounded-md px-3 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
                  :class="
                    settings.size === size.id
                      ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                      : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
                  "
                  @click="chooseSize(size.id)"
                >
                  {{ size.label }}
                </button>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between">
                <p class="text-xs font-medium">不透明度</p>
                <span class="text-[11px] text-gray-500 dark:text-gray-400">
                  {{ Math.round(settings.opacity * 100) }}%
                </span>
              </div>
              <input
                type="range"
                min="0.3"
                max="1"
                step="0.05"
                :value="settings.opacity"
                aria-label="桌宠不透明度"
                class="mt-2 w-full accent-gray-900 dark:accent-gray-100"
                @change="changeOpacity"
              />
            </div>

            <div class="divide-y divide-gray-100 dark:divide-gray-800">
              <div class="flex items-center justify-between gap-4 py-3">
                <div>
                  <p class="text-xs font-medium">允许拖动</p>
                  <p class="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                    拖动桌宠调整位置，位置会自动保存
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="settings.allowDrag"
                  aria-label="允许拖动"
                  class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
                  :class="
                    settings.allowDrag
                      ? 'bg-gray-900 dark:bg-gray-100'
                      : 'bg-gray-300 dark:bg-gray-700'
                  "
                  @click="toggleSetting('allowDrag')"
                >
                  <span
                    class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all dark:bg-gray-900"
                    :class="settings.allowDrag ? 'left-[18px]' : 'left-0.5'"
                  />
                </button>
              </div>

              <div class="flex items-center justify-between gap-4 py-3">
                <div>
                  <p class="text-xs font-medium">待机浮动动画</p>
                  <p class="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                    桌宠待机时轻微上下浮动（系统开启减少动态效果时自动关闭）
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="settings.allowIdle"
                  aria-label="待机浮动动画"
                  class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
                  :class="
                    settings.allowIdle
                      ? 'bg-gray-900 dark:bg-gray-100'
                      : 'bg-gray-300 dark:bg-gray-700'
                  "
                  @click="toggleSetting('allowIdle')"
                >
                  <span
                    class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all dark:bg-gray-900"
                    :class="settings.allowIdle ? 'left-[18px]' : 'left-0.5'"
                  />
                </button>
              </div>

              <div class="flex items-center justify-between gap-4 py-3">
                <div>
                  <p class="text-xs font-medium">显示招呼气泡</p>
                  <p class="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                    桌宠出现时弹出简短问候气泡
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="settings.allowBubble"
                  aria-label="显示招呼气泡"
                  class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
                  :class="
                    settings.allowBubble
                      ? 'bg-gray-900 dark:bg-gray-100'
                      : 'bg-gray-300 dark:bg-gray-700'
                  "
                  @click="toggleSetting('allowBubble')"
                >
                  <span
                    class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all dark:bg-gray-900"
                    :class="settings.allowBubble ? 'left-[18px]' : 'left-0.5'"
                  />
                </button>
              </div>

              <div class="flex items-center justify-between gap-4 py-3">
                <div>
                  <p class="text-xs font-medium">整页截图时隐藏</p>
                  <p class="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                    使用 FullShot 截图时自动隐藏桌宠，避免出现在导出图片中
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  :aria-checked="settings.hideOnCapture"
                  aria-label="整页截图时隐藏"
                  class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
                  :class="
                    settings.hideOnCapture
                      ? 'bg-gray-900 dark:bg-gray-100'
                      : 'bg-gray-300 dark:bg-gray-700'
                  "
                  @click="toggleSetting('hideOnCapture')"
                >
                  <span
                    class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all dark:bg-gray-900"
                    :class="settings.hideOnCapture ? 'left-[18px]' : 'left-0.5'"
                  />
                </button>
              </div>
            </div>

            <div>
              <button
                type="button"
                class="cursor-pointer rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-600 transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800 dark:focus-visible:ring-gray-100/70"
                @click="resetPosition"
              >
                重置桌宠位置
              </button>
            </div>
          </div>
        </section>

        <!-- 显示范围 -->
        <section
          class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
        >
          <h2 class="text-sm font-semibold">显示范围</h2>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            默认所有网页显示；可按域名配置白名单或黑名单（支持子域名匹配，如
            example.com 会匹配 sub.example.com）。
          </p>

          <div class="mt-4 grid gap-2 sm:grid-cols-3">
            <button
              v-for="mode in SITE_MODES"
              :key="mode.id"
              type="button"
              class="cursor-pointer rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
              :class="
                settings.siteMode === mode.id
                  ? 'border-gray-900 bg-gray-50 dark:border-gray-100 dark:bg-gray-800'
                  : 'border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600'
              "
              @click="chooseSiteMode(mode.id)"
            >
              <p class="text-xs font-medium">{{ mode.label }}</p>
              <p class="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                {{ mode.desc }}
              </p>
            </button>
          </div>

          <div v-if="settings.siteMode !== 'all'" class="mt-4">
            <label class="mb-1.5 block text-xs font-medium">
              {{ settings.siteMode === 'allow' ? '白名单网站' : '黑名单网站' }}
            </label>
            <textarea
              v-model="sitesText"
              rows="4"
              :placeholder="sitePlaceholder"
              class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs leading-relaxed outline-none focus:border-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:focus:border-gray-300"
              @change="saveSites"
            />
            <div class="mt-2 flex items-center justify-between gap-3">
              <p class="text-[11px] text-gray-400">
                每行一个域名，也支持用逗号分隔
              </p>
              <button
                type="button"
                class="cursor-pointer rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-200"
                @click="saveSites"
              >
                保存范围
              </button>
            </div>
          </div>
        </section>

        <!-- AI 对话 -->
        <section
          class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
        >
          <div class="flex items-start justify-between gap-4">
            <div>
              <h2 class="text-sm font-semibold">AI 对话</h2>
              <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
                支持 OpenAI 兼容的 Chat Completions
                接口（OpenAI、DeepSeek、Moonshot、Ollama 等）。API Key
                仅保存在本地浏览器，请求由扩展后台代理发送。
              </p>
            </div>
          </div>

          <div class="mt-4 space-y-4">
            <div>
              <label class="mb-1.5 block text-xs font-medium" for="ai-base-url">
                API Base URL
              </label>
              <input
                id="ai-base-url"
                v-model="aiForm.baseUrl"
                type="url"
                placeholder="https://api.openai.com/v1"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:focus:border-gray-300"
              />
              <p class="mt-1 text-[11px] text-gray-400">
                填写到 /v1 即可，会自动拼接 /chat/completions；也可以直接填写完整接口地址。
              </p>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-xs font-medium" for="ai-model">
                  模型
                </label>
                <input
                  id="ai-model"
                  v-model="aiForm.model"
                  type="text"
                  placeholder="gpt-4o-mini"
                  class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:focus:border-gray-300"
                />
              </div>
              <div>
                <label class="mb-1.5 block text-xs font-medium" for="ai-key">
                  API Key
                </label>
                <div class="relative">
                  <input
                    id="ai-key"
                    v-model="aiForm.apiKey"
                    :type="showApiKey ? 'text' : 'password'"
                    autocomplete="off"
                    placeholder="sk-..."
                    class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 pr-14 text-xs outline-none focus:border-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:focus:border-gray-300"
                  />
                  <button
                    type="button"
                    class="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                    @click="showApiKey = !showApiKey"
                  >
                    {{ showApiKey ? '隐藏' : '显示' }}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label class="mb-1.5 block text-xs font-medium" for="ai-prompt">
                角色设定（System Prompt）
              </label>
              <textarea
                id="ai-prompt"
                v-model="aiForm.systemPrompt"
                rows="4"
                placeholder="描述桌宠的性格、说话风格和回答要求"
                class="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs leading-relaxed outline-none focus:border-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:focus:border-gray-300"
              />
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                class="cursor-pointer rounded-lg bg-gray-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-200"
                :disabled="aiSaving"
                @click="saveAiConfig"
              >
                {{ aiSaving ? '保存中…' : '保存 AI 配置' }}
              </button>
              <button
                type="button"
                class="cursor-pointer rounded-lg border border-gray-200 px-4 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                :disabled="aiTesting"
                @click="testAiConnection"
              >
                {{ aiTesting ? '测试中…' : '测试连接' }}
              </button>
              <button
                type="button"
                class="cursor-pointer rounded-lg px-3 py-2 text-xs text-gray-500 hover:text-gray-800 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:text-gray-400 dark:hover:text-gray-200"
                @click="resetAiForm"
              >
                恢复默认
              </button>
            </div>

            <p
              v-if="aiResult"
              class="rounded-lg px-3 py-2 text-xs leading-relaxed"
              :class="
                aiResult.ok
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
              "
              role="status"
              aria-live="polite"
            >
              {{ aiResult.message }}
            </p>
            <p class="text-[11px] text-gray-400">
              在任意网页点击桌宠即可打开对话面板；对话内容仅保存在当前页面会话中，不会上传到除你配置的
              AI 接口之外的任何地方。
            </p>
          </div>
        </section>
      </div>
    </div>

    <!-- Toast -->
    <transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="translate-y-2 opacity-0"
    >
      <div
        v-if="toast"
        class="fixed right-5 bottom-5 z-50 rounded-lg bg-gray-900 px-4 py-2 text-xs text-white shadow-lg dark:bg-gray-100 dark:text-gray-900"
        role="status"
        aria-live="polite"
      >
        {{ toast }}
      </div>
    </transition>
  </div>
</template>
