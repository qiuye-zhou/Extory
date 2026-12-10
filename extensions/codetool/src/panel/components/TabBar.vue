<script setup lang="ts">
defineProps<{
  tabs: { id: string; label: string }[]
  activeId: string
}>()

const emit = defineEmits<{ (e: 'select', id: string): void }>()
</script>

<template>
  <nav
    class="shrink-0 flex items-stretch gap-1 px-2 h-10 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
  >
    <button
      v-for="t in tabs"
      :key="t.id"
      class="relative px-3 my-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center cursor-pointer"
      :class="
        t.id === activeId
          ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 shadow-sm'
          : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-100'
      "
      @click="emit('select', t.id)"
    >
      {{ t.label }}
    </button>
  </nav>
</template>
