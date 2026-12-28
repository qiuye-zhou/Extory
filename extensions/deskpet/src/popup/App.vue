<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import webExtensionPolyfill from 'webextension-polyfill'
import {
  DESKPET_SIZE_PX,
  DESKPET_VARIANTS,
  DEFAULT_DESKPET_SETTINGS,
  getDeskpetEnabled,
  getDeskpetSettings,
  resolveDeskpetVariantName,
  setDeskpetEnabled,
  setDeskpetSettings,
  type DeskpetSize,
  type DeskpetVariant,
  type DeskpetVariantOption,
} from '@extory/shared'
import { useTheme } from '@extory/shared/theme'
import ThemeToggle from '@extory/shared/ui/ThemeToggle.vue'
import logoMark from '@/assets/logo-mark.png'

const browser = webExtensionPolyfill
const { initTheme, disposeTheme } = useTheme()

const enabled = ref(false)
const saving = ref(false)
const tip = ref('')
const settings = ref({
  ...DEFAULT_DESKPET_SETTINGS,
  variantNames: { ...DEFAULT_DESKPET_SETTINGS.variantNames },
})

let tipTimer: ReturnType<typeof setTimeout> | undefined

function showTip(message: string) {
  tip.value = message
  if (tipTimer !== undefined) clearTimeout(tipTimer)
  tipTimer = setTimeout(() => {
    tip.value = ''
    tipTimer = undefined
  }, 2500)
}

function variantPreview(id: string) {
  return browser.runtime.getURL(`assets/characters/dafeiyu/${id}-front.png`)
}

function variantLabel(variant: DeskpetVariantOption) {
  const custom = settings.value.variantNames[variant.id]
  if (typeof custom === 'string' && custom.trim()) return custom.trim()
  return resolveDeskpetVariantName(variant.id, settings.value.variantNames).replace(
    '大飞鱼·',
    '',
  )
}

async function toggleEnabled() {
  if (saving.value) return
  saving.value = true
  const next = !enabled.value
  try {
    await setDeskpetEnabled(next)
    enabled.value = next
  } catch (err) {
    showTip(err instanceof Error ? err.message : '保存失败')
  } finally {
    saving.value = false
  }
}

async function chooseVariant(variant: DeskpetVariant) {
  if (settings.value.variant === variant) return
  try {
    const next = { ...settings.value, variant }
    settings.value = next
    await setDeskpetSettings(next)
  } catch (err) {
    showTip(err instanceof Error ? err.message : '保存失败')
  }
}

async function chooseSize(size: DeskpetSize) {
  if (settings.value.size === size) return
  try {
    const next = { ...settings.value, size }
    settings.value = next
    await setDeskpetSettings(next)
  } catch (err) {
    showTip(err instanceof Error ? err.message : '保存失败')
  }
}

async function openOptions() {
  try {
    await browser.runtime.openOptionsPage()
    window.close()
  } catch {
    try {
      await browser.tabs.create({
        url: browser.runtime.getURL('dist/options/index.html'),
      })
      window.close()
    } catch (err) {
      showTip(err instanceof Error ? err.message : '打开设置失败')
    }
  }
}

const SIZES: { id: DeskpetSize; label: string }[] = [
  { id: 'sm', label: '小' },
  { id: 'md', label: '中' },
  { id: 'lg', label: '大' },
]

onMounted(async () => {
  initTheme()
  try {
    const [isEnabled, storedSettings] = await Promise.all([
      getDeskpetEnabled(),
      getDeskpetSettings(),
    ])
    enabled.value = isEnabled
    settings.value = storedSettings
  } catch (err) {
    console.error(err)
  }
})

onUnmounted(() => {
  disposeTheme()
  if (tipTimer !== undefined) clearTimeout(tipTimer)
})
</script>

<template>
  <div
    class="w-80 bg-linear-to-br from-gray-50 to-gray-100 text-gray-900 dark:from-gray-800 dark:to-gray-900 dark:text-gray-100"
  >
    <header class="border-b border-gray-200 p-4 dark:border-gray-800">
      <div class="flex items-center gap-3">
        <img :src="logoMark" alt="Extory" class="h-9 w-9 shrink-0" />
        <div class="min-w-0 flex-1">
          <h1
            class="truncate text-base font-bold text-gray-800 dark:text-gray-100"
          >
            Extory 桌宠
          </h1>
          <p class="truncate text-[11px] text-gray-500 dark:text-gray-400">
            网页悬浮形象 · 支持 AI 对话
          </p>
        </div>
        <ThemeToggle />
      </div>
    </header>

    <div class="space-y-4 p-4">
      <!-- 总开关 -->
      <div
        class="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2.5 dark:border-gray-700 dark:bg-gray-800"
      >
        <div class="min-w-0">
          <p class="text-xs font-medium text-gray-700 dark:text-gray-200">
            启用桌宠
          </p>
          <p class="mt-0.5 text-[10px] text-gray-400">
            默认关闭，开启后显示在网页右下角
          </p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="enabled"
          aria-label="启用桌宠"
          :disabled="saving"
          class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-gray-100/70"
          :class="
            enabled ? 'bg-gray-900 dark:bg-gray-100' : 'bg-gray-300 dark:bg-gray-700'
          "
          @click="toggleEnabled"
        >
          <span
            class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all dark:bg-gray-900"
            :class="enabled ? 'left-[18px]' : 'left-0.5'"
          />
        </button>
      </div>

      <!-- 形象选择 -->
      <div>
        <p class="mb-2 text-[11px] font-medium text-gray-500 dark:text-gray-400">
          桌宠形象
        </p>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="variant in DESKPET_VARIANTS"
            :key="variant.id"
            type="button"
            class="flex cursor-pointer flex-col items-center gap-1 rounded-lg border bg-white px-1.5 py-2 transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:bg-gray-800 dark:focus-visible:ring-gray-100/70"
            :class="
              settings.variant === variant.id
                ? 'border-gray-900 ring-1 ring-gray-900/10 dark:border-gray-100'
                : 'border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600'
            "
            @click="chooseVariant(variant.id)"
          >
            <img
              :src="variantPreview(variant.id)"
              :alt="variant.name"
              class="h-14 w-auto object-contain"
            />
            <span
              class="line-clamp-1 text-[10px] text-gray-600 dark:text-gray-300"
            >
              {{ variantLabel(variant) }}
            </span>
          </button>
          <button
            type="button"
            class="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed bg-white px-1.5 py-2 text-gray-400 transition-colors hover:border-gray-400 hover:text-gray-600 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:bg-gray-800 dark:hover:border-gray-500 dark:hover:text-gray-300 dark:focus-visible:ring-gray-100/70"
            :class="
              settings.variant === 'custom'
                ? 'border-gray-900 text-gray-600 dark:border-gray-100 dark:text-gray-300'
                : 'border-gray-300 dark:border-gray-600'
            "
            @click="openOptions"
          >
            <span class="text-lg leading-none">＋</span>
            <span class="text-[10px]">自定义</span>
          </button>
        </div>
      </div>

      <!-- 尺寸 -->
      <div class="flex items-center justify-between gap-3">
        <p class="text-[11px] font-medium text-gray-500 dark:text-gray-400">
          显示尺寸
        </p>
        <div
          class="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 dark:border-gray-700 dark:bg-gray-800"
        >
          <button
            v-for="size in SIZES"
            :key="size.id"
            type="button"
            class="cursor-pointer rounded-md px-3 py-1 text-[11px] transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
            :class="
              settings.size === size.id
                ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
            "
            :title="`${DESKPET_SIZE_PX[size.id]}px`"
            @click="chooseSize(size.id)"
          >
            {{ size.label }}
          </button>
        </div>
      </div>

      <button
        type="button"
        class="w-full cursor-pointer rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-600 transition-colors hover:border-gray-300 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-gray-600 dark:hover:bg-gray-700 dark:focus-visible:ring-gray-100/70"
        @click="openOptions"
      >
        打开完整设置（范围 / AI 对话 / 自定义形象）
      </button>

      <p
        v-if="tip"
        class="text-xs text-red-500"
        role="status"
        aria-live="polite"
      >
        {{ tip }}
      </p>
    </div>
  </div>
</template>
