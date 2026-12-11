<script setup lang="ts">
import { reactive, ref } from 'vue'
import {
  RADIX_FIELDS,
  parseBig,
  formatBig,
  type RadixBase,
} from '../../utils/radix'
import CopyButton from '../CopyButton.vue'

const values = reactive<Record<RadixBase, string>>({
  2: '',
  8: '',
  10: '',
  16: '',
})
const error = ref('')

function onInput(base: RadixBase, val: string) {
  values[base] = val
  const trimmed = val.trim()
  if (!trimmed) {
    error.value = ''
    for (const f of RADIX_FIELDS) if (f.base !== base) values[f.base] = ''
    return
  }
  try {
    const big = parseBig(val, base)
    error.value = ''
    for (const f of RADIX_FIELDS) {
      if (f.base !== base) values[f.base] = formatBig(big, f.base)
    }
  } catch (e) {
    error.value = (e as Error).message
  }
}
</script>

<template>
  <div class="flex h-full flex-col gap-2 p-3">
    <div class="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
      在任意一个框中输入数字，其它进制自动同步（任意精度，支持负数）。
    </div>

    <div
      v-if="error"
      class="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-200"
      role="alert"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="h-3.5 w-3.5 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
      {{ error }}
    </div>

    <div class="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-auto">
      <div
        v-for="f in RADIX_FIELDS"
        :key="f.base"
        class="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white transition focus-within:border-neutral-900 focus-within:ring-2 focus-within:ring-neutral-200 dark:border-neutral-700 dark:bg-neutral-800 dark:focus-within:border-neutral-400 dark:focus-within:ring-neutral-700"
      >
        <div
          class="flex items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50 px-3 py-1.5 text-xs font-medium dark:border-neutral-700/60 dark:bg-neutral-900"
        >
          <span>
            {{ f.label }}
            <span
              v-if="f.prefix"
              class="ml-1 font-mono-code text-[10px] font-normal text-neutral-400 dark:text-neutral-500"
              >{{ f.prefix }}</span
            >
          </span>
          <CopyButton :text="values[f.base]" />
        </div>
        <input
          :value="values[f.base]"
          spellcheck="false"
          :aria-label="f.label"
          :placeholder="`输入 ${f.label}`"
          class="bg-transparent px-3 py-2 text-sm font-mono-code text-neutral-700 outline-none tabular-nums placeholder:text-neutral-300 dark:text-neutral-300 dark:placeholder:text-neutral-600"
          @input="onInput(f.base, ($event.target as HTMLInputElement).value)"
        />
      </div>
    </div>
  </div>
</template>
