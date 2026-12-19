<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { Icon } from '@iconify/vue'
import { useTodos, type TodoItem, parseLocalDate } from '@/composables/useTodos'
import { showSuccess, showInfo } from '@/composables/useToast'

const props = defineProps<{
  isOpen: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const {
  todos,
  loadTodos,
  addTodo,
  toggleTodo,
  removeTodo,
  updateTodo,
  exportToMarkdown,
  importFromMarkdown,
  startWatching,
  stopWatching,
} = useTodos()

// 新增待办
const newText = ref('')
const newDueDate = ref('')

// 编辑状态
const editingId = ref<number | null>(null)
const editText = ref('')
const editDueDate = ref('')

// 过滤
type FilterType = 'all' | 'active' | 'completed'
const currentFilter = ref<FilterType>('all')

// 排序
type SortType = 'newest' | 'oldest'
const currentSort = ref<SortType>('newest')

const filteredTodos = computed(() => {
  let list: TodoItem[]
  switch (currentFilter.value) {
    case 'active':
      list = todos.value.filter((t) => !t.completed)
      break
    case 'completed':
      list = todos.value.filter((t) => t.completed)
      break
    default:
      list = [...todos.value]
  }
  // 按截止时间排序，无截止日期的排在最后
  list.sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return 0
    if (!a.dueDate) return 1
    if (!b.dueDate) return -1
    const diff =
      parseLocalDate(a.dueDate).getTime() - parseLocalDate(b.dueDate).getTime()
    return currentSort.value === 'newest' ? diff : -diff
  })
  return list
})

const activeCount = computed(
  () => todos.value.filter((t) => !t.completed).length,
)

const handleAdd = async () => {
  if (!newText.value.trim()) return
  await addTodo(newText.value, newDueDate.value || null)
  newText.value = ''
  newDueDate.value = ''
}

const startEdit = (todo: TodoItem) => {
  editingId.value = todo.id
  editText.value = todo.text
  editDueDate.value = todo.dueDate || ''
}

const saveEdit = async () => {
  if (editingId.value === null || !editText.value.trim()) return
  await updateTodo(editingId.value, {
    text: editText.value,
    dueDate: editDueDate.value || null,
  })
  editingId.value = null
  editText.value = ''
  editDueDate.value = ''
}

const cancelEdit = () => {
  editingId.value = null
  editText.value = ''
  editDueDate.value = ''
}

const handleExport = () => {
  const content = exportToMarkdown()
  if (!content) return
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `todos-${new Date().toISOString().slice(0, 10)}.md`
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 立即 revoke 会让部分浏览器中断下载，延迟释放
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const importFileRef = ref<HTMLInputElement | null>(null)

const handleImportClick = () => {
  importFileRef.value?.click()
}

const handleImport = async (event: Event) => {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return

  try {
    const text = await file.text()
    const count = await importFromMarkdown(text)
    if (count > 0) {
      showSuccess(`成功导入 ${count} 条待办`)
    } else {
      showInfo('未找到可导入的待办项')
    }
  } catch (err) {
    showInfo((err as Error)?.message || '导入失败，请检查文件内容')
  } finally {
    target.value = ''
  }
}

const isOverdue = (todo: TodoItem) => {
  if (!todo.dueDate || todo.completed) return false
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return parseLocalDate(todo.dueDate) < today
}

const formatDate = (dateStr: string) => {
  const date = parseLocalDate(dateStr)
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && props.isOpen) {
    if (editingId.value !== null) {
      cancelEdit()
    } else {
      emit('close')
    }
  }
}

onMounted(() => {
  loadTodos()
  startWatching()
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  stopWatching()
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <Teleport to="body">
    <input
      ref="importFileRef"
      type="file"
      accept=".md,.txt,.markdown"
      @change="handleImport"
      class="hidden"
    />
    <Transition name="modal">
      <div
        v-if="isOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="待办事项"
        @click.self="emit('close')"
      >
        <div
          class="flex max-h-[80vh] w-full max-w-lg flex-col rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
          @click.stop
        >
          <!-- 头部 -->
          <div class="flex items-center justify-between p-5 pb-3">
            <div class="flex min-w-0 items-center gap-2">
              <Icon
                icon="mdi:clipboard-check-outline"
                class="shrink-0 text-xl text-gray-400"
              />
              <h3
                class="truncate text-lg font-semibold text-gray-900 dark:text-gray-100"
              >
                待办事项
              </h3>
              <span
                v-if="activeCount > 0"
                class="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs tabular-nums text-gray-600 dark:bg-gray-800 dark:text-gray-300"
              >
                {{ activeCount }} 项未完成
              </span>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="导入 Markdown"
                title="导入 Markdown"
                class="cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:hover:bg-gray-800 dark:focus-visible:ring-gray-100/70"
                @click="handleImportClick"
              >
                <Icon
                  icon="mdi:import"
                  class="text-base text-gray-500 dark:text-gray-400"
                />
              </button>
              <button
                type="button"
                aria-label="导出 Markdown"
                title="导出 Markdown"
                class="cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:hover:bg-gray-800 dark:focus-visible:ring-gray-100/70"
                @click="handleExport"
              >
                <Icon
                  icon="mdi:export"
                  class="text-base text-gray-500 dark:text-gray-400"
                />
              </button>
              <button
                type="button"
                aria-label="关闭待办事项"
                class="cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-gray-900/70 focus-visible:outline-none dark:hover:bg-gray-800 dark:focus-visible:ring-gray-100/70"
                @click="emit('close')"
              >
                <Icon
                  icon="mdi:close"
                  class="text-lg text-gray-500 dark:text-gray-400"
                />
              </button>
            </div>
          </div>

          <!-- 过滤标签 & 排序 -->
          <div class="flex items-center gap-1 px-5 pb-3">
            <button
              v-for="filter in [
                { key: 'all', label: '全部' },
                { key: 'active', label: '未完成' },
                { key: 'completed', label: '已完成' },
              ] as const"
              :key="filter.key"
              @click="currentFilter = filter.key"
              :class="[
                'px-3 py-1 text-xs rounded-full transition-colors cursor-pointer',
                currentFilter === filter.key
                  ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700',
              ]"
            >
              {{ filter.label }}
            </button>
            <div class="ml-auto">
              <button
                @click="
                  currentSort = currentSort === 'newest' ? 'oldest' : 'newest'
                "
                class="flex items-center gap-1 px-2 py-1 text-xs rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                :title="
                  currentSort === 'newest' ? '最近截止在前' : '最远截止在前'
                "
              >
                <Icon
                  :icon="
                    currentSort === 'newest'
                      ? 'mdi:sort-calendar-descending'
                      : 'mdi:sort-calendar-ascending'
                  "
                  class="text-sm"
                />
                <span>{{ currentSort === 'newest' ? '临近' : '远期' }}</span>
              </button>
            </div>
          </div>

          <!-- 添加待办 -->
          <div class="px-5 pb-3">
            <div class="flex gap-2">
              <input
                v-model="newText"
                @keyup.enter="handleAdd"
                type="text"
                placeholder="添加新待办..."
                class="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-950 text-gray-800 dark:text-gray-200 placeholder-gray-400 focus:border-gray-900 focus:outline-none dark:focus:border-gray-100"
              />
              <input
                v-model="newDueDate"
                type="date"
                title="截止日期"
                class="px-2 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-950 text-gray-800 dark:text-gray-200 focus:border-gray-900 focus:outline-none dark:focus:border-gray-100"
              />
              <button
                @click="handleAdd"
                :disabled="!newText.trim()"
                class="px-3 py-2 bg-gray-900 hover:bg-gray-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-lg transition-colors cursor-pointer dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-300 dark:disabled:bg-gray-800 dark:disabled:text-gray-600"
              >
                <Icon icon="mdi:plus" class="text-lg" />
              </button>
            </div>
          </div>

          <!-- 待办列表 -->
          <div class="flex-1 overflow-y-auto px-5 pb-5 space-y-1">
            <div
              v-if="filteredTodos.length === 0"
              class="text-center py-8 text-gray-400 dark:text-gray-500"
            >
              <Icon icon="mdi:clipboard-text-outline" class="text-3xl mb-2" />
              <p class="text-sm">
                {{
                  currentFilter === 'all' ? '暂无待办事项' : '没有匹配的待办'
                }}
              </p>
            </div>

            <div
              v-for="todo in filteredTodos"
              :key="todo.id"
              class="group flex items-start gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors"
            >
              <!-- 复选框 -->
              <button
                @click="toggleTodo(todo.id)"
                class="mt-0.5 shrink-0 cursor-pointer"
              >
                <Icon
                  :icon="
                    todo.completed
                      ? 'mdi:checkbox-marked-circle'
                      : 'mdi:checkbox-blank-circle-outline'
                  "
                  class="text-xl"
                  :class="
                    todo.completed
                      ? 'text-green-500'
                      : 'text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-gray-100'
                  "
                />
              </button>

              <!-- 内容 -->
              <div class="flex-1 min-w-0" v-if="editingId !== todo.id">
                <p
                  class="text-sm text-gray-800 dark:text-gray-200 wrap-break-words"
                  :class="{
                    'line-through text-gray-400 dark:text-gray-500':
                      todo.completed,
                  }"
                >
                  {{ todo.text }}
                </p>
                <p
                  v-if="todo.dueDate"
                  class="text-xs mt-1"
                  :class="
                    isOverdue(todo)
                      ? 'text-red-500'
                      : 'text-gray-400 dark:text-gray-500'
                  "
                >
                  <Icon icon="mdi:calendar" class="inline text-xs mr-0.5" />
                  {{ formatDate(todo.dueDate) }}
                  <span v-if="isOverdue(todo)">（已过期）</span>
                </p>
              </div>

              <!-- 编辑模式 -->
              <div v-else class="flex-1 space-y-2">
                <input
                  v-model="editText"
                  @keyup.enter="saveEdit"
                  @keyup.escape="cancelEdit"
                  type="text"
                  class="w-full px-2 py-1 text-sm border border-gray-200 dark:border-gray-700 rounded bg-white dark:bg-gray-950 text-gray-800 dark:text-gray-200 focus:border-gray-900 focus:outline-none dark:focus:border-gray-100"
                />
                <div class="flex gap-2">
                  <input
                    v-model="editDueDate"
                    type="date"
                    class="px-2 py-1 text-xs border border-gray-200 dark:border-gray-700 rounded bg-white dark:bg-gray-950 text-gray-800 dark:text-gray-200 focus:border-gray-900 focus:outline-none dark:focus:border-gray-100"
                  />
                  <button
                    @click="saveEdit"
                    class="px-2 py-1 text-xs bg-gray-900 text-white rounded hover:bg-gray-700 transition-colors cursor-pointer dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-300"
                  >
                    保存
                  </button>
                  <button
                    @click="cancelEdit"
                    class="px-2 py-1 text-xs bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              </div>

              <!-- 操作按钮 -->
              <div
                v-if="editingId !== todo.id"
                class="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <button
                  @click="startEdit(todo)"
                  class="p-1 text-gray-400 hover:text-gray-900 rounded transition-colors cursor-pointer dark:hover:text-gray-100"
                >
                  <Icon icon="mdi:pencil" class="text-sm" />
                </button>
                <button
                  @click="removeTodo(todo.id)"
                  class="p-1 text-gray-400 hover:text-red-500 rounded transition-colors cursor-pointer"
                >
                  <Icon icon="mdi:delete" class="text-sm" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
