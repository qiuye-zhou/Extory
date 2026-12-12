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
    class="flex h-11 shrink-0 items-stretch gap-1 overflow-x-auto border-b border-gray-200 bg-white px-2 dark:border-gray-800 dark:bg-gray-900"
  >
    <button
      v-for="t in tabs"
      :key="t.id"
      type="button"
      role="tab"
      :aria-selected="t.id === activeId"
      class="relative my-1.5 flex cursor-pointer items-center rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:focus-visible:ring-gray-100/70"
      :class="
        t.id === activeId
          ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100'
      "
      @click="emit('select', t.id)"
    >
      {{ t.label }}
    </button>
  </nav>
</template>
