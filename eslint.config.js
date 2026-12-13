import globals from 'globals'
import tseslint from 'typescript-eslint'
import pluginVue from 'eslint-plugin-vue'
import prettier from 'eslint-plugin-prettier'
import prettierConfig from 'eslint-config-prettier'
import qiuyeConfig from 'eslint-config-qiuye'

const codeFiles = ['**/*.{js,mjs,cjs,ts,mts,cts,vue}']

// 业务源码：运行在浏览器环境（browser 由 unplugin-auto-import 注入）
const sourceFiles = [
  'apps/*/src/**/*.{js,mjs,cjs,ts,mts,cts,vue}',
  'extensions/*/src/**/*.{js,mjs,cjs,ts,mts,cts,vue}',
  'packages/*/src/**/*.{js,mjs,cjs,ts,mts,cts,vue}',
]

// 构建脚本与配置文件：运行在 Node 环境
const toolingFiles = [
  '**/scripts/**/*.{js,mjs,cjs,ts,mts,cts}',
  '**/*.config.{js,mjs,cjs,ts,mts,cts}',
  'eslint.config.js',
]

export default [
  // 产物与依赖目录不参与检查
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/extension/**',
      '**/public/**',
      '**/*.d.ts',
    ],
  },
  // 公共基础规则（TypeScript + Vue 解析器 + unicorn/import 插件）
  ...qiuyeConfig,
  // prettier 插件注册
  {
    files: codeFiles,
    plugins: { prettier },
  },
  // 源码全局变量
  {
    files: sourceFiles,
    languageOptions: {
      globals: { ...globals.browser, browser: 'readonly' },
    },
  },
  // 构建脚本全局变量
  {
    files: toolingFiles,
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  // Vue 推荐规则
  ...pluginVue.configs['flat/essential'],
  // Vue 内使用 TypeScript 解析器
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: { parser: tseslint.parser },
    },
  },
  // 统一规则收尾：关闭与 prettier 冲突的规则，再由 prettier 统一格式
  {
    files: codeFiles,
    rules: {
      ...prettierConfig.rules,
      'prettier/prettier': 'error',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'vue/multi-word-component-names': 'off',
      'vue/no-unused-vars': 'off',
      semi: ['error', 'never'],
    },
  },
]
