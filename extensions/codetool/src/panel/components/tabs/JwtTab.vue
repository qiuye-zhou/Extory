<script setup lang="ts">
import { computed, ref } from 'vue'
import { decodeJwt, getJwtExpiry, type JwtDecoded } from '../../utils/jwt'
import CopyButton from '../CopyButton.vue'

const SAMPLE =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'

const token = ref('')

const decoded = computed<{ data: JwtDecoded | null; error: string }>(() => {
  const t = token.value.trim()
  if (!t) return { data: null, error: '' }
  try {
    return { data: decodeJwt(t), error: '' }
  } catch (e) {
    return { data: null, error: (e as Error).message }
  }
})

const expiry = computed(() =>
  decoded.value.data ? getJwtExpiry(decoded.value.data.payload.parsed) : null,
)

const expiryTone = computed(() => {
  const status = expiry.value?.status ?? ''
  if (status.startsWith('已过期')) return 'expired'
  if (status.startsWith('尚未生效')) return 'pending'
  if (status.startsWith('有效')) return 'valid'
  return 'neutral'
})

const card =
  'flex min-h-0 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-800'
const cardHead =
  'flex items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50 px-3 py-1.5 text-xs font-medium dark:border-neutral-700/60 dark:bg-neutral-900'
</script>

<template>
  <div class="flex h-full flex-col gap-2 p-3">
    <!-- 输入区 -->
    <div class="flex flex-col gap-1">
      <div
        class="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400"
      >
        <span>JWT Token</span>
        <button
          type="button"
          class="rounded text-[11px] font-medium text-neutral-400 transition-colors hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/70 dark:text-neutral-500 dark:hover:text-neutral-100"
          @click="token = SAMPLE"
        >
          填入示例
        </button>
      </div>
      <textarea
        v-model="token"
        spellcheck="false"
        aria-label="JWT Token"
        placeholder="粘贴 JWT（形如 xxxxx.yyyyy.zzzzz）..."
        class="h-20 w-full rounded-lg border border-neutral-200 bg-white p-3 text-sm font-mono-code transition outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-200 dark:border-neutral-700 dark:bg-neutral-800 dark:focus:border-neutral-400 dark:focus:ring-neutral-700"
      />
    </div>

    <div
      v-if="decoded.error"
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
      {{ decoded.error }}
    </div>

    <!-- 结果区 -->
    <div
      v-if="decoded.data"
      class="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-auto lg:grid-cols-2"
    >
      <!-- Header -->
      <section :class="card">
        <div :class="cardHead">
          <span>Header</span>
          <CopyButton :text="decoded.data.header.json" />
        </div>
        <pre
          class="flex-1 overflow-auto p-3 text-xs font-mono-code leading-relaxed text-neutral-700 dark:text-neutral-300"
          >{{ decoded.data.header.json || decoded.data.header.error }}</pre
        >
      </section>

      <!-- Payload -->
      <section :class="card">
        <div :class="cardHead">
          <span>Payload</span>
          <CopyButton :text="decoded.data.payload.json" />
        </div>
        <pre
          class="flex-1 overflow-auto p-3 text-xs font-mono-code leading-relaxed text-neutral-700 dark:text-neutral-300"
          >{{ decoded.data.payload.json || decoded.data.payload.error }}</pre
        >
      </section>

      <!-- Signature + 状态 -->
      <section
        class="overflow-hidden rounded-lg border border-neutral-200 bg-white lg:col-span-2 dark:border-neutral-700 dark:bg-neutral-800"
      >
        <div :class="cardHead">
          <span>Signature（Hex）</span>
          <CopyButton :text="decoded.data.signature" />
        </div>
        <div
          class="flex flex-wrap items-center gap-x-6 gap-y-2 px-3 py-2.5 text-xs"
        >
          <code
            class="break-all font-mono-code text-neutral-700 dark:text-neutral-300"
          >
            {{ decoded.data.signature || '（无签名段）' }}
          </code>
          <span
            v-if="expiry"
            class="ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
            :class="{
              'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300':
                expiryTone === 'expired',
              'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300':
                expiryTone === 'pending',
              'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300':
                expiryTone === 'valid',
              'bg-neutral-100 text-neutral-500 dark:bg-neutral-700 dark:text-neutral-300':
                expiryTone === 'neutral',
            }"
          >
            {{ expiry.status }}
          </span>
        </div>
        <p
          class="border-t border-neutral-100 px-3 py-1.5 text-[10px] text-neutral-400 dark:border-neutral-700/60 dark:text-neutral-500"
        >
          仅解码 header / payload，不做签名校验。
        </p>
      </section>
    </div>

    <div
      v-else-if="!decoded.error"
      class="flex flex-1 items-center justify-center text-xs text-neutral-400 dark:text-neutral-500"
    >
      粘贴 JWT 后自动解析 Header / Payload / Signature
    </div>
  </div>
</template>
