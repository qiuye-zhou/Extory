<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch,
} from 'vue'
import PageCard from './components/PageCard.vue'
import SettingsPanel from './components/SettingsPanel.vue'
import {
  DEFAULT_SETTINGS,
  PAGE_SIZES,
  mmToPx,
  type PageItem,
  type Settings,
} from './types'
import {
  jobStorageKey,
  type CaptureJob,
  type CaptureTile,
} from '@/utils/capture'
import { buildPdf, type PdfImagePage } from '@/utils/pdf'
import logoMark from '@/assets/logo-mark.png'
import ThemeToggle from '@/components/ThemeToggle.vue'
import { useTheme } from '@/composables/useTheme'

interface LoadedTile {
  bitmap: ImageBitmap
  cssY: number
  cssH: number
  cssWidth: number
  captureCssWidth: number
}

interface PageMetrics {
  pageW: number
  pageH: number
  margin: number
  headerPx: number
  footerPx: number
  contentX: number
  contentY: number
  contentW: number
  contentH: number
  cssScale: number
  sliceCss: number
}

/** 预览缩略图渲染宽度 */
const PREVIEW_WIDTH = 560
/** 单屏截图解码后的最大宽度，控制内存占用 */
const MAX_TILE_WIDTH = 1600
/** 导出整页 PNG 时的限制 */
const MAX_PNG_WIDTH = 1600
const MAX_PNG_HEIGHT = 24000
const MAX_PNG_AREA = 40_000_000

const job = shallowRef<CaptureJob | null>(null)
const loading = ref(true)
const loadingText = ref('正在读取截图…')
const loadError = ref('')
const settings = reactive<Settings>({ ...DEFAULT_SETTINGS })
const pages = ref<PageItem[]>([])
const previews = ref<Record<string, string>>({})
const building = ref(false)
const exporting = ref(false)
const exportText = ref('')
const toast = ref('')
const tilesReady = ref(false)
const docWidthCss = ref(1)
const docHeightCss = ref(0)

const { initTheme, disposeTheme } = useTheme()

let tiles: LoadedTile[] = []
let buildToken = 0
let buildTimer: ReturnType<typeof setTimeout> | undefined
let toastTimer: ReturnType<typeof setTimeout> | undefined

const activePages = computed(() => pages.value.filter((page) => !page.removed))
const deletedPages = computed(() => pages.value.filter((page) => page.removed))
const docHeightLabel = computed(() => Math.round(docHeightCss.value))
const pageAspect = computed(() => {
  const size = PAGE_SIZES[settings.size]
  return settings.orientation === 'landscape'
    ? size.height / size.width
    : size.width / size.height
})

// 只有会改变分页边界的设置才需要重新分页；
// 清晰度只影响导出、页眉页脚只影响绘制内容，均不重置页面编辑。
watch(
  () => [settings.size, settings.orientation, settings.margin],
  () => {
    if (!job.value) return
    refreshPages()
    schedulePreview()
  },
)

watch(
  () => [settings.header, settings.footer],
  () => {
    if (!job.value) return
    schedulePreview()
  },
)

onMounted(() => {
  initTheme()
  void load()
})

onBeforeUnmount(() => {
  disposeTheme()
  if (buildTimer !== undefined) clearTimeout(buildTimer)
  if (toastTimer !== undefined) clearTimeout(toastTimer)
  disposeTiles()
})

async function load() {
  loading.value = true
  loadError.value = ''

  try {
    const id = new URLSearchParams(location.search).get('job')
    if (!id) throw new Error('缺少截图任务 ID，请从扩展重新发起截图')

    const key = jobStorageKey(id)
    const data = await browser.storage.local.get(key)
    const captured = data[key] as CaptureJob | undefined
    if (!captured?.tiles?.length) {
      throw new Error('截图数据不存在，可能已被新的截图任务覆盖')
    }

    job.value = captured
    docWidthCss.value = Math.max(
      1,
      Math.min(
        ...captured.tiles.map(
          (tile) => tile.cssWidth || captured.viewportCssWidth,
        ),
      ),
    )
    docHeightCss.value = Math.max(
      ...captured.tiles.map((tile) => tile.cssY + tile.cssH),
    )

    await decodeTiles(captured.tiles)
    tilesReady.value = true

    // 释放 dataURL 字符串，只保留标题等元信息
    job.value = { ...captured, tiles: [] }

    refreshPages({ force: true })
    await buildPreviews()
  } catch (err) {
    loadError.value = (err as Error)?.message || '加载截图失败'
    // 加载中途失败时释放已解码的位图，避免内存滞留
    disposeTiles()
  } finally {
    loading.value = false
  }
}

function disposeTiles() {
  for (const tile of tiles) tile.bitmap.close()
  tiles = []
}

async function decodeTiles(captured: CaptureTile[]) {
  tiles = []
  for (let index = 0; index < captured.length; index++) {
    loadingText.value = `正在解码截图 ${index + 1} / ${captured.length}…`
    await nextTick()
    const tile = captured[index]
    const bitmap = await decodeTile(tile)
    tiles.push({
      bitmap,
      cssY: tile.cssY,
      cssH: tile.cssH,
      cssWidth: tile.cssWidth || docWidthCss.value,
      captureCssWidth: tile.captureCssWidth || captured[0].captureCssWidth,
    })
    tile.dataUrl = ''
  }
}

async function decodeTile(tile: CaptureTile): Promise<ImageBitmap> {
  const raw = await createImageBitmap(dataUrlToBlob(tile.dataUrl))
  if (raw.width <= MAX_TILE_WIDTH) return raw

  const width = MAX_TILE_WIDTH
  const height = Math.max(1, Math.round((raw.height * width) / raw.width))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建画布')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(raw, 0, 0, width, height)
  raw.close()
  return createImageBitmap(canvas)
}

function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',')
  const header = dataUrl.slice(0, comma)
  const mime = /data:([^;]+)/.exec(header)?.[1] || 'image/jpeg'
  const binary = atob(dataUrl.slice(comma + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function getMetrics(dpi: number): PageMetrics {
  const size = PAGE_SIZES[settings.size]
  let pageWidthMm = size.width
  let pageHeightMm = size.height
  if (settings.orientation === 'landscape') {
    const swap = pageWidthMm
    pageWidthMm = pageHeightMm
    pageHeightMm = swap
  }

  const marginMm = Math.min(
    Math.max(0, settings.margin),
    Math.min(pageWidthMm, pageHeightMm) / 5,
  )
  const headerPx = mmToPx(settings.header ? 7 : 0, dpi)
  const footerPx = mmToPx(settings.footer ? 7 : 0, dpi)
  const pageW = mmToPx(pageWidthMm, dpi)
  const pageH = mmToPx(pageHeightMm, dpi)
  const margin = mmToPx(marginMm, dpi)
  const contentW = Math.max(1, pageW - margin * 2)
  const contentH = Math.max(1, pageH - margin * 2 - headerPx - footerPx)
  const cssScale = contentW / Math.max(1, docWidthCss.value)

  return {
    pageW,
    pageH,
    margin,
    headerPx,
    footerPx,
    contentX: margin,
    contentY: margin + headerPx,
    contentW,
    contentH,
    cssScale,
    sliceCss: contentH / cssScale,
  }
}

/**
 * 重新计算分页边界。
 * 若分页结果与当前一致（例如只切了页眉开关），保留页面上的旋转 / 删除状态，
 * 避免用户编辑被无关设置重置。
 */
function refreshPages(options: { force?: boolean } = {}) {
  const { sliceCss } = getMetrics(settings.dpi)
  const total = Math.max(
    1,
    Math.min(300, Math.ceil(docHeightCss.value / Math.max(1, sliceCss) - 1e-6)),
  )
  const next = Array.from({ length: total }, (_, index) => {
    const start = index * sliceCss
    return { start, end: Math.min(docHeightCss.value, start + sliceCss) }
  })

  if (!options.force && isSamePagination(next)) return

  const previous = pages.value
  pages.value = next.map(({ start, end }, index): PageItem => {
    const old = previous[index]
    return {
      id: `page-${index}`,
      start,
      end,
      rotate: options.force ? 0 : (old?.rotate ?? 0),
      removed: options.force ? false : (old?.removed ?? false),
    }
  })
  previews.value = {}
}

function isSamePagination(next: { start: number; end: number }[]): boolean {
  if (next.length !== pages.value.length) return false
  return next.every((page, index) => {
    const old = pages.value[index]
    return (
      old !== undefined &&
      Math.abs(page.start - old.start) < 0.5 &&
      Math.abs(page.end - old.end) < 0.5
    )
  })
}

function schedulePreview() {
  if (buildTimer !== undefined) clearTimeout(buildTimer)
  buildTimer = setTimeout(() => {
    void buildPreviews()
  }, 120)
}

async function buildPreviews() {
  if (!tiles.length) return
  const token = ++buildToken
  building.value = true

  try {
    const list = activePages.value
    const next: Record<string, string> = {}
    for (let index = 0; index < list.length; index++) {
      if (token !== buildToken) return
      const page = list[index]
      const canvas = renderPage(
        page,
        settings.dpi,
        PREVIEW_WIDTH,
        index + 1,
        list.length,
      )
      next[page.id] = canvas.toDataURL('image/jpeg', 0.82)
      await yieldToUi()
    }
    if (token !== buildToken) return
    previews.value = next
  } finally {
    if (token === buildToken) building.value = false
  }
}

function renderPage(
  page: PageItem,
  dpi: number,
  targetWidth: number,
  index: number,
  total: number,
): HTMLCanvasElement {
  const metrics = getMetrics(dpi)
  const k = targetWidth / metrics.pageW
  const width = Math.max(1, Math.round(metrics.pageW * k))
  const height = Math.max(1, Math.round(metrics.pageH * k))

  const base = document.createElement('canvas')
  base.width = width
  base.height = height
  const ctx = base.getContext('2d')
  if (!ctx) throw new Error('无法创建画布')

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)

  ctx.save()
  ctx.beginPath()
  ctx.rect(
    metrics.contentX * k,
    metrics.contentY * k,
    metrics.contentW * k,
    metrics.contentH * k,
  )
  ctx.clip()
  drawRegion(
    ctx,
    page.start,
    page.end,
    metrics.contentX * k,
    metrics.contentY * k,
    metrics.contentW * k,
    metrics.cssScale * k,
  )
  ctx.restore()

  drawHeaderFooter(ctx, metrics, dpi, k, width, height, index, total)

  return page.rotate ? rotateCanvas(base, page.rotate) : base
}

function drawRegion(
  ctx: CanvasRenderingContext2D,
  start: number,
  end: number,
  dx: number,
  dy: number,
  dw: number,
  scale: number,
) {
  for (const tile of tiles) {
    const top = Math.max(start, tile.cssY - 0.5)
    const bottom = Math.min(end, tile.cssY + tile.cssH)
    if (bottom <= top) continue

    const bitmap = tile.bitmap
    const srcW =
      bitmap.width *
      Math.min(1, tile.cssWidth / Math.max(1, tile.captureCssWidth))
    const srcY = ((top - tile.cssY) / tile.cssH) * bitmap.height
    const srcH = ((bottom - top) / tile.cssH) * bitmap.height
    if (srcH <= 0) continue

    ctx.drawImage(
      bitmap,
      0,
      srcY,
      srcW,
      srcH,
      dx,
      dy + (top - start) * scale,
      dw,
      (bottom - top) * scale,
    )
  }
}

function drawHeaderFooter(
  ctx: CanvasRenderingContext2D,
  metrics: PageMetrics,
  dpi: number,
  k: number,
  width: number,
  height: number,
  index: number,
  total: number,
) {
  const fontPx = Math.max(6, mmToPx(3.2, dpi) * k)
  ctx.font = `500 ${fontPx}px -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif`
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#737373'

  const innerWidth = width - metrics.margin * k * 2
  const title = job.value?.title || '页面截图'

  if (settings.header) {
    const y = (metrics.margin + metrics.headerPx / 2) * k
    ctx.textAlign = 'left'
    ctx.fillText(
      truncateText(ctx, title, innerWidth * 0.72),
      metrics.margin * k,
      y,
    )
    ctx.textAlign = 'right'
    ctx.fillText(
      formatDateTime(job.value?.createdAt || Date.now()),
      width - metrics.margin * k,
      y,
    )
  }

  if (settings.footer) {
    const y = height - (metrics.margin + metrics.footerPx / 2) * k
    ctx.textAlign = 'left'
    ctx.fillText(
      truncateText(ctx, shortUrl(job.value?.url || ''), innerWidth * 0.68),
      metrics.margin * k,
      y,
    )
    ctx.textAlign = 'right'
    ctx.fillText(`第 ${index} / ${total} 页`, width - metrics.margin * k, y)
  }
}

function rotateCanvas(
  base: HTMLCanvasElement,
  degrees: number,
): HTMLCanvasElement {
  const output = document.createElement('canvas')
  const swap = degrees % 180 !== 0
  output.width = swap ? base.height : base.width
  output.height = swap ? base.width : base.height

  const ctx = output.getContext('2d')
  if (!ctx) throw new Error('无法创建画布')

  if (degrees === 90) {
    ctx.translate(output.width, 0)
    ctx.rotate(Math.PI / 2)
  } else if (degrees === 180) {
    ctx.translate(output.width, output.height)
    ctx.rotate(Math.PI)
  } else {
    ctx.translate(0, output.height)
    ctx.rotate(-Math.PI / 2)
  }
  ctx.drawImage(base, 0, 0)
  return output
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let result = text
  while (result.length > 1 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1)
  }
  return `${result}…`
}

function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

function rotatePage(page: PageItem) {
  page.rotate = ((page.rotate + 90) % 360) as PageItem['rotate']
  schedulePreview()
}

function removePage(page: PageItem) {
  page.removed = true
  schedulePreview()
}

function restorePage(page: PageItem) {
  page.removed = false
  schedulePreview()
}

function resetPages() {
  for (const page of pages.value) {
    page.rotate = 0
    page.removed = false
  }
  schedulePreview()
}

async function exportPdf() {
  if (exporting.value || building.value) return
  const list = activePages.value
  if (!list.length) {
    showToast('没有可导出的页面')
    return
  }

  exporting.value = true
  exportText.value = '正在准备…'

  try {
    const dpi = settings.dpi
    const metrics = getMetrics(dpi)
    const pageW = metrics.pageW
    // 分页图片全部驻留内存，先做一次体量预估，避免浏览器标签页直接崩溃
    const pixelBudget = pageW * metrics.pageH * list.length
    if (pixelBudget > 300_000_000) {
      showToast('页数过多或清晰度过高，请降低 DPI 后重试')
      return
    }

    const pdfPages: PdfImagePage[] = []

    for (let index = 0; index < list.length; index++) {
      exportText.value = `正在生成第 ${index + 1} / ${list.length} 页`
      await yieldToUi()
      const canvas = renderPage(list[index], dpi, pageW, index + 1, list.length)
      const jpeg = dataUrlToBytes(
        canvas.toDataURL('image/jpeg', settings.quality),
      )
      pdfPages.push({
        jpeg,
        widthPt: (canvas.width / dpi) * 72,
        heightPt: (canvas.height / dpi) * 72,
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
      })
    }

    exportText.value = '正在写入 PDF 文件…'
    await yieldToUi()

    const bytes = buildPdf(pdfPages)
    const blob = new Blob([bytes], { type: 'application/pdf' })
    downloadBlob(blob, buildFilename('pdf'))
    showToast(`PDF 已生成，共 ${list.length} 页`)
  } catch (err) {
    console.error(err)
    showToast((err as Error)?.message || '导出 PDF 失败')
  } finally {
    exporting.value = false
    exportText.value = ''
  }
}

async function exportPng() {
  if (exporting.value || building.value) return
  if (!tiles.length) return

  exporting.value = true
  exportText.value = '正在拼接整页长图…'

  try {
    await yieldToUi()

    const docW = docWidthCss.value
    const docH = docHeightCss.value
    let scale = Math.min(1, MAX_PNG_WIDTH / docW)
    scale = Math.min(scale, Math.sqrt(MAX_PNG_AREA / (docW * docH)))
    if (docH * scale > MAX_PNG_HEIGHT) scale = MAX_PNG_HEIGHT / docH

    const width = Math.max(1, Math.round(docW * scale))
    const height = Math.max(1, Math.round(docH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法创建画布')

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.imageSmoothingQuality = 'high'
    drawRegion(ctx, 0, docH, 0, 0, width, width / docW)

    const blob = await canvasToBlob(canvas)
    downloadBlob(blob, buildFilename('png'))
    showToast(
      scale < 0.999
        ? '整页截图已生成（超长页面已按比例缩小）'
        : '整页截图已生成',
    )
  } catch (err) {
    console.error(err)
    showToast((err as Error)?.message || '导出长图失败')
  } finally {
    exporting.value = false
    exportText.value = ''
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('生成图片失败'))
    }, 'image/png')
  })
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 15000)
}

function buildFilename(extension: string): string {
  const title =
    (job.value?.title || 'page')
      .replace(/[\\/:*?"<>|]/g, '')
      .trim()
      .slice(0, 60) || 'page'
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`
  return `${title}-${stamp}.${extension}`
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function showToast(message: string) {
  toast.value = message
  if (toastTimer !== undefined) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, 3200)
}

function reload() {
  location.reload()
}
</script>

<template>
  <div
    class="flex h-screen flex-col bg-neutral-100 text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
  >
    <header
      class="flex h-14 shrink-0 items-center gap-3 border-b border-neutral-200 bg-white/90 px-4 backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/90"
    >
      <img :src="logoMark" alt="FullShot" class="h-8 w-8 shrink-0" />
      <div class="min-w-0">
        <h1 class="truncate text-sm font-semibold tracking-tight">
          整页截图 · PDF 预览
        </h1>
        <p
          class="truncate text-[11px] text-neutral-500 dark:text-neutral-400"
          :title="job?.url"
        >
          {{ job?.title || '未命名页面' }}
          <span v-if="job?.url" class="text-neutral-400 dark:text-neutral-500">
            · {{ job.url }}
          </span>
        </p>
      </div>

      <div class="ml-auto flex shrink-0 items-center gap-2">
        <span
          class="hidden text-[11px] text-neutral-500 tabular-nums md:inline dark:text-neutral-400"
        >
          {{ docHeightLabel }} px 高 · {{ activePages.length }} 页
        </span>
        <span class="mx-1 hidden h-5 w-px bg-neutral-200 md:block dark:bg-neutral-800" />
        <ThemeToggle />
        <button
          type="button"
          class="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 transition hover:border-neutral-300 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/70 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:bg-neutral-800 dark:focus-visible:ring-neutral-100/70"
          :disabled="exporting || building || !tilesReady"
          @click="exportPng"
        >
          导出整页 PNG
        </button>
        <button
          type="button"
          class="rounded-lg bg-neutral-900 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300 dark:focus-visible:ring-neutral-100/40 dark:focus-visible:ring-offset-neutral-900"
          :disabled="exporting || building || !tilesReady"
          @click="exportPdf"
        >
          下载 PDF
        </button>
      </div>
    </header>

    <div
      v-if="loading"
      class="flex flex-1 flex-col items-center justify-center gap-4 bg-neutral-50 text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400"
      role="status"
      aria-live="polite"
    >
      <span
        class="h-8 w-8 animate-spin rounded-full border-2 border-neutral-200 border-t-neutral-900 dark:border-neutral-700 dark:border-t-neutral-100"
      />
      <p class="text-sm">{{ loadingText }}</p>
      <p class="text-[11px] text-neutral-400 dark:text-neutral-500">
        长页面需要逐屏解码，请稍候
      </p>
    </div>

    <div
      v-else-if="loadError"
      class="flex flex-1 flex-col items-center justify-center gap-3 bg-neutral-50 px-6 text-center dark:bg-neutral-900"
    >
      <div
        class="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
      >
        <svg
          viewBox="0 0 24 24"
          class="h-5 w-5"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        >
          <path d="M12 8v4M12 16h.01" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      </div>
      <p class="text-sm font-medium text-neutral-800 dark:text-neutral-200">
        无法打开截图
      </p>
      <p
        class="max-w-md text-xs leading-relaxed text-neutral-500 dark:text-neutral-400"
      >
        {{ loadError }}
      </p>
      <button
        type="button"
        class="mt-1 rounded-lg bg-neutral-900 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/40 focus-visible:ring-offset-2 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
        @click="reload"
      >
        重新加载
      </button>
    </div>

    <div v-else class="flex min-h-0 flex-1">
      <SettingsPanel
        :settings="settings"
        :page-count="pages.length"
        :removed-count="deletedPages.length"
        :building="building"
        @reset-pages="resetPages"
      />

      <main class="min-w-0 flex-1 overflow-y-auto">
        <div class="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
          <div
            class="mb-4 flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400"
          >
            <span
              class="h-1.5 w-1.5 rounded-full bg-neutral-900 dark:bg-neutral-100"
            />
            <span>
              已按 {{ settings.size.toUpperCase() }} 分页，超长内容会进入下一页
            </span>
            <span
              v-if="building"
              class="ml-auto flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300"
            >
              <span
                class="h-3 w-3 animate-spin rounded-full border border-neutral-300 border-t-neutral-900 dark:border-neutral-700 dark:border-t-neutral-100"
              />
              生成预览…
            </span>
          </div>

          <div
            class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-5"
          >
            <PageCard
              v-for="(page, index) in activePages"
              :key="page.id"
              :page="page"
              :preview="previews[page.id]"
              :index="index + 1"
              :total="activePages.length"
              :aspect="pageAspect"
              @rotate="rotatePage(page)"
              @remove="removePage(page)"
            />
          </div>

          <div v-if="deletedPages.length" class="mt-8">
            <h3
              class="mb-2 text-[11px] font-semibold tracking-wider text-neutral-400 uppercase dark:text-neutral-500"
            >
              已删除的页面
            </h3>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="page in deletedPages"
                :key="page.id"
                type="button"
                class="rounded-lg border border-dashed border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-500 transition hover:border-neutral-900 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/70 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:border-neutral-300 dark:hover:text-neutral-100"
                @click="restorePage(page)"
              >
                恢复第 {{ pages.indexOf(page) + 1 }} 页
              </button>
            </div>
          </div>

          <p
            class="mt-8 text-center text-[11px] text-neutral-400 dark:text-neutral-500"
          >
            截图已自动处理懒加载图片与固定头部；如需调整分页，请使用左侧设置。
          </p>
        </div>
      </main>
    </div>

    <div
      v-if="exporting"
      class="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/40 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <div
        class="w-72 rounded-2xl bg-white p-6 text-center shadow-xl dark:bg-neutral-800"
      >
        <span
          class="mx-auto block h-8 w-8 animate-spin rounded-full border-2 border-neutral-200 border-t-neutral-900 dark:border-neutral-700 dark:border-t-neutral-100"
        />
        <p
          class="mt-4 text-sm font-medium text-neutral-800 dark:text-neutral-200"
        >
          {{ exportText || '正在导出…' }}
        </p>
        <p class="mt-1 text-[11px] text-neutral-400 dark:text-neutral-500">
          页面较多或清晰度较高时，需要一点时间
        </p>
      </div>
    </div>

    <Transition name="fade">
      <div
        v-if="toast"
        class="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-neutral-900/90 px-4 py-2 text-xs text-white shadow-lg backdrop-blur-sm dark:bg-neutral-700/95"
        role="status"
        aria-live="polite"
      >
        {{ toast }}
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
