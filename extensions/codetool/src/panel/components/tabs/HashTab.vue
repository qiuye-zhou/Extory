<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { HASH_ALGOS, hashAll, type HashAlgo } from '../../utils/hash'
import CopyButton from '../CopyButton.vue'

const input = ref('')
const debounced = ref('')
let timer: ReturnType<typeof setTimeout> | null = null

watch(input, (v) => {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => (debounced.value = v), 150)
})

onUnmounted(() => {
  if (timer) clearTimeout(timer)
})

const results = computed<Record<HashAlgo, string>>(() =>
  debounced.value ? hashAll(debounced.value) : ({} as Record<HashAlgo, string>),
)
</script>

<template>
  <div class="flex h-full flex-col gap-2 p-3">
    <!-- 输入 -->
    <div class="flex min-h-0 flex-1 flex-col gap-1">
      <div
        class="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400"
      >
        <span>输入文本（按 UTF-8 编码计算）</span>
        <span class="text-[10px] tabular-nums">{{ input.length }} 字符</span>
      </div>
      <textarea
        v-model="input"
        spellcheck="false"
        placeholder="输入要计算哈希的文本..."
        aria-label="待计算哈希的文本"
        class="min-h-0 w-full flex-1 rounded-lg border border-neutral-200 bg-white p-3 text-sm font-mono-code transition outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-200 dark:border-neutral-700 dark:bg-neutral-800 dark:focus:border-neutral-400 dark:focus:ring-neutral-700"
      />
    </div>

    <!-- 结果 -->
    <div
      class="grid max-h-[45%] grid-cols-1 gap-2 overflow-auto sm:grid-cols-2"
    >
      <div
        v-for="algo in HASH_ALGOS"
        :key="algo.algo"
        class="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-800"
      >
        <div
          class="flex items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50 px-3 py-1.5 text-xs font-medium dark:border-neutral-700/60 dark:bg-neutral-900"
        >
          <span>
            {{ algo.label }}
            <span class="text-neutral-400 dark:text-neutral-500"
              >/{{ algo.bitLength }}</span
            >
          </span>
          <CopyButton :text="results[algo.algo] ?? ''" />
        </div>
        <code
          class="flex min-h-10 items-center break-all px-3 py-1.5 text-xs font-mono-code text-neutral-700 dark:text-neutral-300"
        >
          {{ results[algo.algo] || '—' }}
        </code>
      </div>
    </div>
  </div>
</template>
