<script setup lang="ts">
defineProps<{
  tabs: { id: string; label: string }[]
  activeId: string
}>()

const emit = defineEmits<{ (e: 'select', id: string): void }>()
</script>

<template>
  <nav
    role="tablist"
    aria-label="工具分类"
    class="flex h-11 shrink-0 items-stretch gap-1 overflow-x-auto border-b border-neutral-200 bg-white px-2 dark:border-neutral-800 dark:bg-neutral-900"
  >
    <button
      v-for="t in tabs"
      :key="t.id"
      type="button"
      role="tab"
      :aria-selected="t.id === activeId"
      class="relative my-1.5 flex cursor-pointer items-center rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/70 dark:focus-visible:ring-neutral-100/70"
      :class="
        t.id === activeId
          ? 'bg-neutral-900 text-white shadow-sm dark:bg-neutral-100 dark:text-neutral-900'
          : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
      "
      @click="emit('select', t.id)"
    >
      {{ t.label }}
    </button>
  </nav>
</template>
