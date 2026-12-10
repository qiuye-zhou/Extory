<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { HASH_ALGOS, hashAll, type HashAlgo } from '../../utils/hash'

const input = ref('')
const debounced = ref('')
let timer: ReturnType<typeof setTimeout> | null = null

watch(input, (v) => {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => (debounced.value = v), 150)
})

const results = computed<Record<HashAlgo, string>>(() =>
  debounced.value ? hashAll(debounced.value) : ({} as Record<HashAlgo, string>),
)

async function copy(text: string, e: MouseEvent) {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    const btn = e.currentTarget as HTMLElement
    const orig = btn.textContent
    btn.textContent = '已复制'
    setTimeout(() => (btn.textContent = orig), 1000)
  } catch {
    /* ignore */
  }
}
</script>

<template>
  <div class="h-full flex flex-col p-3 gap-2">
    <!-- 输入 -->
    <div class="flex flex-col gap-1 flex-1 min-h-0">
      <div
        class="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400"
      >
        <span>输入文本（按 UTF-8 编码计算）</span>
        <span class="text-[10px]">{{ input.length }} 字符</span>
      </div>
      <textarea
        v-model="input"
        spellcheck="false"
        placeholder="输入要计算哈希的文本..."
        class="flex-1 min-h-0 w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 p-3 text-sm font-mono-code outline-none focus:border-neutral-900 dark:focus:border-neutral-400 transition"
      />
    </div>

    <!-- 结果 -->
    <div
      class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[45%] overflow-auto"
    >
      <div
        v-for="algo in HASH_ALGOS"
        :key="algo.algo"
        class="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 overflow-hidden flex flex-col"
      >
        <div
          class="flex items-center justify-between px-3 py-1.5 text-xs font-medium bg-neutral-50 dark:bg-neutral-900"
        >
          <span
            >{{ algo.label }}
            <span class="text-neutral-400 dark:text-neutral-500">/{{ algo.bitLength }}</span></span
          >
          <button
            class="text-neutral-400 dark:text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 transition disabled:opacity-30 cursor-pointer"
            :disabled="!results[algo.algo]"
            @click="(e) => copy(results[algo.algo], e)"
          >
            复制
          </button>
        </div>
        <code
          class="px-3 py-1.5 text-xs font-mono-code text-neutral-700 dark:text-neutral-300 break-all min-h-10 flex items-center"
        >
          {{ results[algo.algo] || '—' }}
        </code>
      </div>
    </div>
  </div>
</template>
