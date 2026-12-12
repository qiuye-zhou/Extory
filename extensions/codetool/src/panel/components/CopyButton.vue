<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    text: string
    label?: string
    copiedLabel?: string
  }>(),
  { label: '复制', copiedLabel: '已复制' },
)

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

const disabled = computed(() => !props.text)

async function copy() {
  if (disabled.value) return
  try {
    await navigator.clipboard.writeText(props.text)
    copied.value = true
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      copied.value = false
    }, 1200)
  } catch {
    // 剪贴板不可用时保持原样，避免误导用户
  }
}

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <button
    type="button"
    :disabled="disabled"
    class="rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:ring-gray-100/70"
    :class="
      copied
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-gray-400 hover:text-gray-900 dark:text-gray-500 dark:hover:text-gray-100'
    "
    @click.stop="copy"
  >
    {{ copied ? copiedLabel : label }}
  </button>
</template>
