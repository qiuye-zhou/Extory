import { defineConfig } from 'tsup'

export default defineConfig([
  // 运行时入口：storage / messaging → dist/index.js
  {
    entry: { index: 'src/index.ts' },
    format: ['esm'],
    dts: true,
    clean: true,
    sourcemap: true,
  },
  // 构建工具入口：context / manifest / prepare → dist/build/index.js
  // （clean: false，避免清掉上一个 entry 的产物）
  {
    entry: { 'build/index': 'src/build/index.ts' },
    format: ['esm'],
    dts: true,
    clean: false,
    sourcemap: true,
  },
])
