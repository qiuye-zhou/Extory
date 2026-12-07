# QiuyeTab

一个简约而功能丰富的浏览器新标签页扩展，基于 Vue 3 + TypeScript + Tailwind CSS 构建。

## 功能特性

### 新标签页

- **实时时钟与问候语** — 显示当前时间和日期，根据时段自动切换问候语，支持开关控制
- **智能搜索栏** — 支持多种搜索引擎，具有搜索推荐预测功能
- **搜索推荐预测** — 基于搜索历史和热门搜索词的双层智能推荐系统，支持键盘导航，历史记录项显示删除按钮
- **URL 直接访问** — 智能识别输入内容是否为 URL（支持协议头和常见顶级域名 TLD），直接打开对应网站
- **常用网站快捷方式** — 可拖拽排序的网站快捷入口，支持 Iconify 图标和自动获取网站 Favicon

### 主题与外观

- **主题切换** — 浅色 / 深色 / 跟随系统三种模式，通过 `matchMedia` 实时监听系统主题变化
- **自定义背景** — 三种背景模式：
  - 默认渐变背景（带装饰性径向模糊）
  - 自定义图片 URL（仅允许 http/https，内置 XSS 防护）
  - 本地上传图片（自动压缩至 1920×1080、80% JPEG 质量）
- **本地图片轮播** — 自动每 60 秒切换本地上传的背景图片
- **背景透明度调节** — 自由调整背景图片的透明度（0% ~ 100%）

### 布局设置

- **搜索栏位置** — 自定义搜索栏的垂直位置（0% ~ 100%），支持顶部、居中、底部快速定位
- **时间显示开关** — 可控制是否显示时间和日期

### 待办事项

- **待办管理** — 支持添加、编辑、删除待办事项，可设置截止日期
- **智能筛选** — 按全部 / 进行中 / 已完成筛选，按截止日期排序，自动检测逾期
- **即将到来提醒** — 左上角卡片展示未来 7 天内未完成的待办，颜色标记区分（今天=红色、明天=橙色）
- **Markdown 导入/导出** — 支持 `[x]` / `[ ]` 格式的 Markdown 文件导入导出（单次上限 1000 行）
- **跨标签页同步** — 监听 `chrome.storage.onChanged` 事件，多标签页实时同步

### 设置面板

滑入式右侧设置面板，包含 6 个设置页面（使用 `defineAsyncComponent` 懒加载）：

| 页面 | 功能 |
|------|------|
| 搜索引擎 | 在 5 个搜索引擎（百度、Google、必应、搜狗、360）之间单选切换 |
| 外观设置 | 主题选择、背景类型切换、本地背景管理（添加/删除/开关）、存储用量显示、透明度滑块 |
| 布局设置 | 搜索栏垂直位置滑块、时间显示开关 |
| 常用网站 | 网站快捷方式的增删改查、拖拽排序、自动获取 Favicon |
| 快捷操作 | 时间显示开关 |
| 标签页管理 | 列出当前窗口所有标签页，支持切换和关闭（监听 `tabs.onRemoved` 和 `tabs.onUpdated`） |

## 技术栈

| 类别 | 技术 |
|------|------|
| 前端框架 | Vue 3 (Composition API + `<script setup>`) |
| 开发语言 | TypeScript (strict mode) |
| 构建工具 | Vite 7 |
| 样式框架 | Tailwind CSS v4（`@tailwindcss/vite` 插件） |
| 状态管理 | Pinia 3 |
| 图标方案 | Iconify (`@iconify/vue`) |
| 浏览器兼容 | WebExtension Polyfill (Chrome / Edge / Firefox) |
| 代码规范 | ESLint v9 + Prettier（自定义 `eslint-config-qiuye`） |
| Git Hooks | Husky + lint-staged |
| 自动导入 | unplugin-auto-import（Vue API + `browser` 全局导入） |
| 包管理器 | pnpm |

## 项目结构

```
src/
├── background/          # 后台服务工作线程
│   └── index.js         # 处理 Favicon 代理请求
├── composables/         # 组合式函数
│   ├── useDragSort.ts   # 拖拽排序
│   ├── useFavoriteSites.ts # 常用网站管理（单例）
│   ├── useToast.ts      # 全局通知提示
│   └── useTodos.ts      # 待办事项管理（单例）
├── config/              # 配置文件
│   ├── defaultSites.ts  # 默认常用网站
│   └── searchEngines.ts # 搜索引擎配置
├── newtab/              # 新标签页
│   ├── components/      # 组件
│   │   ├── settings/    # 设置页面组件
│   │   │   ├── AppearanceSettings.vue
│   │   │   ├── FavoriteSitesSettings.vue
│   │   │   ├── LayoutSettings.vue
│   │   │   ├── QuickActionsSettings.vue
│   │   │   ├── SearchSettings.vue
│   │   │   └── TabsManagementSettings.vue
│   │   ├── MainContent.vue     # 主内容区域
│   │   ├── SettingsPanel.vue   # 设置面板
│   │   ├── Toast.vue           # 通知组件
│   │   └── TodoList.vue        # 待办列表
│   ├── store/           # Pinia 状态管理
│   │   ├── modules/
│   │   │   └── settings.ts
│   │   └── index.ts
│   ├── App.vue          # 根组件
│   └── main.ts          # 入口文件
├── popup/               # 弹出窗口
│   ├── components/
│   │   ├── BottomOperation.vue
│   │   ├── HeadArea.vue
│   │   └── TimeClock.vue
│   ├── store/
│   ├── App.vue
│   └── main.ts
├── style/               # 全局样式
│   └── main.css
├── utils/               # 工具函数
│   ├── favicon.ts       # Favicon 处理
│   ├── imageUtils.ts    # 图片压缩和存储管理
│   ├── index.ts         # 统一导出
│   ├── searchSuggestions.ts # 搜索推荐逻辑
│   ├── storage.ts       # 浏览器存储封装
│   └── validation.ts    # URL 校验
├── manifest.ts          # 扩展配置生成
└── vite-env.d.ts        # Vite 类型声明
```

## 快速开始

### 环境要求

- Node.js >= 18
- pnpm >= 8

### 安装与构建

```bash
# 克隆项目
git clone https://github.com/qiuye-zhou/qiuyetab.git
cd qiuyetab

# 安装依赖
pnpm install

# 构建生产版本
pnpm build
```

### 可用脚本

| 命令 | 说明 |
|------|------|
| `pnpm build` | 构建生产版本（清理 → Vite 构建 → 生成 manifest + 复制资源） |
| `pnpm lint` | ESLint 检查并自动修复 |
| `pnpm format` | Prettier 格式化代码 |
| `pnpm format:check` | Prettier 格式检查（不修改文件） |
| `pnpm typecheck` | TypeScript 类型检查 |
| `pnpm preview` | 预览构建产物 |

### 浏览器安装

#### Chrome / Edge

1. 构建完成后，打开浏览器扩展管理页面 (`chrome://extensions/`)
2. 开启 **开发者模式**
3. 点击 **加载已解压的扩展程序**
4. 选择项目根目录下的 `extension` 文件夹

#### Firefox

1. 打开 `about:debugging#/runtime/this-firefox`
2. 点击 **临时加载附加组件**
3. 选择 `extension` 文件夹中的 `manifest.json`

## 权限说明

| 权限 | 用途 |
|------|------|
| `tabs` | 标签页管理（列出、切换、关闭当前窗口的标签页） |
| `storage` | 持久化用户设置、搜索历史、待办事项和本地背景图片 |
| `activeTab` | 访问当前活动标签页信息 |

> **注意**：Favicon 自动获取通过后台服务工作线程代理请求实现，无需 `host_permissions`，利用 `activeTab` 权限已足够。

## 许可证

本项目基于 [Apache-2.0 License](LICENSE) 开源。