<script setup lang="ts">
import { computed } from 'vue'
import { PAGE_SIZES, type PageSizeKey, type Settings } from '../types'

const props = defineProps<{
  settings: Settings
  pageCount: number
  removedCount: number
  building: boolean
}>()

const emit = defineEmits<{ 'reset-pages': [] }>()

// 父组件传入的是 reactive 对象，这里只读取其属性并直接写回，
// 避免深拷贝导致设置与预览不同步。
const settings = props.settings
const sizeKeys = Object.keys(PAGE_SIZES) as PageSizeKey[]
const dpiOptions = [150, 200, 300]
const isEdited = computed(() => props.removedCount > 0)
const qualityPercent = computed(() => Math.round(props.settings.quality * 100))

const sectionTitle =
  'text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400 dark:text-gray-500'
const fieldLabel = 'text-xs text-gray-500 dark:text-gray-400'
const segmentWrap = 'grid gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-800'
const segmentBtn =
  'rounded-md py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70'
const segmentOn = 'bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100'
const segmentOff =
  'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
</script>

<template>
  <aside
    class="w-[300px] shrink-0 overflow-y-auto border-r border-gray-200 bg-white max-lg:w-[264px] dark:border-gray-800 dark:bg-gray-900"
  >
    <div class="space-y-7 p-5">
      <section class="space-y-3">
        <h2 :class="sectionTitle">页面</h2>

        <label class="block">
          <span :class="[fieldLabel, 'mb-1.5 block']">纸张尺寸</span>
          <select
            v-model="settings.size"
            class="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition-colors focus:border-gray-900 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-200 dark:focus:border-gray-100"
          >
            <option v-for="key in sizeKeys" :key="key" :value="key">
              {{ PAGE_SIZES[key].label }}
            </option>
          </select>
        </label>

        <div>
          <span :class="[fieldLabel, 'mb-1.5 block']">方向</span>
          <div :class="[segmentWrap, 'grid-cols-2']">
            <button
              type="button"
              :class="[
                segmentBtn,
                settings.orientation === 'portrait' ? segmentOn : segmentOff,
              ]"
              @click="settings.orientation = 'portrait'"
            >
              纵向
            </button>
            <button
              type="button"
              :class="[
                segmentBtn,
                settings.orientation === 'landscape' ? segmentOn : segmentOff,
              ]"
              @click="settings.orientation = 'landscape'"
            >
              横向
            </button>
          </div>
        </div>

        <div>
          <div class="mb-1.5 flex items-center justify-between text-xs">
            <span :class="fieldLabel">页边距</span>
            <span
              class="font-medium text-gray-700 tabular-nums dark:text-gray-300"
            >
              {{ settings.margin }} mm
            </span>
          </div>
          <input
            v-model.number="settings.margin"
            type="range"
            min="0"
            max="30"
            step="1"
            class="range w-full"
          />
        </div>
      </section>

      <section class="space-y-3">
        <h2 :class="sectionTitle">输出质量</h2>

        <div>
          <span :class="[fieldLabel, 'mb-1.5 block']">清晰度</span>
          <div :class="[segmentWrap, 'grid-cols-3']">
            <button
              v-for="dpi in dpiOptions"
              :key="dpi"
              type="button"
              :class="[
                segmentBtn,
                settings.dpi === dpi ? segmentOn : segmentOff,
              ]"
              @click="settings.dpi = dpi"
            >
              {{ dpi }}
            </button>
          </div>
          <p class="mt-1.5 text-[11px] text-gray-400 dark:text-gray-500">
            {{ settings.dpi }} DPI · 数值越高越清晰、文件越大
          </p>
        </div>

        <div>
          <div class="mb-1.5 flex items-center justify-between text-xs">
            <span :class="fieldLabel">JPEG 质量</span>
            <span
              class="font-medium text-gray-700 tabular-nums dark:text-gray-300"
            >
              {{ qualityPercent }}%
            </span>
          </div>
          <input
            v-model.number="settings.quality"
            type="range"
            min="0.6"
            max="0.98"
            step="0.01"
            class="range w-full"
          />
        </div>
      </section>

      <section class="space-y-3">
        <h2 :class="sectionTitle">页眉页脚</h2>

        <button
          type="button"
          role="switch"
          :aria-checked="settings.header"
          class="flex w-full cursor-pointer items-center justify-between rounded-lg py-0.5 text-left focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
          @click="settings.header = !settings.header"
        >
          <span class="text-xs text-gray-600 dark:text-gray-400">
            页眉（标题 / 日期）
          </span>
          <span
            class="relative h-5 w-9 rounded-full transition-colors"
            :class="
              settings.header
                ? 'bg-gray-900 dark:bg-gray-100'
                : 'bg-gray-300 dark:bg-gray-700'
            "
          >
            <span
              class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all dark:bg-gray-900"
              :class="settings.header ? 'left-[18px]' : 'left-0.5'"
            />
          </span>
        </button>

        <button
          type="button"
          role="switch"
          :aria-checked="settings.footer"
          class="flex w-full cursor-pointer items-center justify-between rounded-lg py-0.5 text-left focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
          @click="settings.footer = !settings.footer"
        >
          <span class="text-xs text-gray-600 dark:text-gray-400">
            页脚（网址 / 页码）
          </span>
          <span
            class="relative h-5 w-9 rounded-full transition-colors"
            :class="
              settings.footer
                ? 'bg-gray-900 dark:bg-gray-100'
                : 'bg-gray-300 dark:bg-gray-700'
            "
          >
            <span
              class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all dark:bg-gray-900"
              :class="settings.footer ? 'left-[18px]' : 'left-0.5'"
            />
          </span>
        </button>
      </section>

      <section
        class="space-y-2 border-t border-gray-100 pt-5 dark:border-gray-800"
      >
        <div class="flex items-center justify-between text-xs">
          <span :class="fieldLabel">分页结果</span>
          <span
            class="font-medium text-gray-700 tabular-nums dark:text-gray-300"
          >
            {{ pageCount - removedCount }} 页
          </span>
        </div>
        <button
          type="button"
          class="w-full rounded-lg border border-gray-200 py-2 text-xs text-gray-600 transition-colors hover:border-gray-400 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-800 dark:text-gray-400 dark:hover:border-gray-600 dark:hover:text-gray-100 dark:focus-visible:ring-gray-100/70"
          :disabled="!isEdited"
          @click="emit('reset-pages')"
        >
          恢复被删除的页面
        </button>
        <p
          class="pt-1 text-[11px] leading-relaxed text-gray-400 dark:text-gray-500"
        >
          修改纸张、方向或页边距会重新分页；已设置的旋转与删除会按页序尽量保留，不会因清晰度或页眉页脚调整而重置。
        </p>
      </section>

      <p
        v-if="building"
        class="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-[11px] text-gray-600 dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-400"
      >
        正在重新生成预览…
      </p>
    </div>
  </aside>
</template>
