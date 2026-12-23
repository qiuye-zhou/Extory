# Extory

一套浏览器扩展 monorepo：每个功能既能独立构建为单独的扩展，也能合并构建为一体化的「工具箱」扩展。

<p align="center">
  <img src="logo.png" alt="Extory" width="96" />
</p>

<p>
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-171717" />
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3.5-42b883" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6.0-3178c6" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff" />
  <img alt="pnpm" src="https://img.shields.io/badge/pnpm-workspace-f69220" />
</p>

## 包含的扩展

| 包 | 说明 | 能力 |
| --- | --- | --- |
| `apps/combined` | **Extory 工具箱**（聚合版） | 在一个扩展内集成新标签页、整页截图转 PDF、编码工具面板 |
| `extensions/qiuyetab` | **QiuyeTab** 新标签页 | 时钟问候、智能搜索与推荐、常用网站、主题/背景、待办事项、可开关的自定义新标签页 |
| `extensions/fullshot` | **FullShot** 整页截图转 PDF | 整页长截图、预览编辑、分页 PDF / 长图导出、历史上限可配的截图记录 |
| `extensions/codetool` | **CodeTool** 编码工具面板 | Base64 / URL / Unicode / HTML 实体 / Hex / JWT / 时间戳 / Hash / 进制转换 |

> 聚合版 `combined` 会复用三个功能包的构建产物，并按功能命名空间组装，适合作为单一扩展分发；三个 `extensions/*` 也可以各自独立打包。

## 目录结构

```
Extory/
├─ apps/
│  └─ combined/          # 聚合应用：合并多个功能包为单一扩展
│     ├─ src/
│     │  ├─ popup/       # 聚合弹窗（工具入口）
│     │  ├─ background/  # 组装各功能后台逻辑
│     │  └─ manifest.ts  # 聚合 manifest 定义
│     └─ scripts/        # 组装与 manifest 生成
├─ extensions/
│  ├─ qiuyetab/          # 功能包：新标签页
│  ├─ fullshot/          # 功能包：整页截图转 PDF
│  └─ codetool/          # 功能包：编码工具面板
├─ packages/
│  └─ shared/            # 公共代码：运行时工具、主题与 UI 组件、构建工具
├─ pnpm-workspace.yaml   # workspace 划分
├─ tsconfig.base.json    # 基础 TS 配置
└─ package.json          # 根脚本入口
```

每个功能包的结构基本一致：`src/` 为源码，`scripts/` 为构建前/后处理，`extension/` 为构建产物（`pnpm build` 生成，已被 `.gitignore` 忽略）。

## 环境要求

- Node.js >= 20
- [pnpm](https://pnpm.io/)

## 快速开始

```bash
# 安装依赖
pnpm install

# 构建聚合版扩展（会先构建三个功能包，再组装）
pnpm build
```

构建产物位置：

| 目标 | 产物目录 |
| --- | --- |
| 聚合版 | `apps/combined/extension/` |
| QiuyeTab | `extensions/qiuyetab/extension/` |
| FullShot | `extensions/fullshot/extension/` |
| CodeTool | `extensions/codetool/extension/` |

### 在浏览器中加载

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 开启右上角「开发者模式」。
3. 点击「加载已解压的扩展程序」。
4. 选择上表中对应的 `extension/` 目录（聚合版选 `apps/combined/extension/`）。

> 修改代码后重新执行构建命令，并在扩展管理页点击「重新加载」即可生效。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `pnpm build` | 构建 `@extory/shared` 与聚合版 `combined`（含三个功能包） |
| `pnpm build:shared` | 仅构建公共包（改完 `packages/shared` 后单独执行） |
| `pnpm build:combined` | 仅构建聚合版 |
| `pnpm build:qiuyetab` | 构建公共包并单独打包 QiuyeTab |
| `pnpm build:fullshot` | 构建公共包并单独打包 FullShot |
| `pnpm build:codetool` | 构建公共包并单独打包 CodeTool |
| `pnpm dev` | 先构建公共包，再并行启动三个功能包的开发模式（端口 2233 / 2234 / 2235） |
| `pnpm dev:qiuyetab` | 构建公共包并启动 QiuyeTab 开发模式 |
| `pnpm dev:fullshot` | 构建公共包并启动 FullShot 开发模式 |
| `pnpm dev:codetool` | 构建公共包并启动 CodeTool 开发模式 |
| `pnpm typecheck` | 全仓库 TypeScript 类型检查 |
| `pnpm lint` | 全仓库 ESLint 检查 |
| `pnpm lint:fix` | 全仓库 ESLint 自动修复 |
| `pnpm format` | 全仓库 Prettier 格式化 |
| `pnpm clean` | 清理各包构建产物 |

### 开发模式说明

`pnpm dev:xxx` 会以 `NODE_ENV=development` 构建一次，并在 `extension/` 中生成指向本地 Vite 服务的入口页面；之后修改 Vue 源码即可热更新。浏览器中同样加载对应包的 `extension/` 目录。

- QiuyeTab 默认端口 `2233`
- CodeTool 默认端口 `2234`
- FullShot 默认端口 `2235`
- 聚合版默认端口 `2236`（聚合包无独立 `dev` 脚本）

可通过环境变量覆盖端口，例如 `PORT=3000 pnpm dev:fullshot`。

## 架构说明

### 共享包 `@extory/shared`

- `@extory/shared`：运行时工具，供扩展 UI 使用：
  - `storage` / `messaging`：`local` + `sync` 分层读写；
  - `fullshot-history`：FullShot 截图历史的读写、上限裁剪与时间格式化，独立版与聚合版 popup 共用；
  - `newtab`：自定义新标签页开关（`newtab:enabled`）的读取与保存。
- `@extory/shared/theme` 与 `@extory/shared/ui/ThemeToggle.vue`：主题状态 composable（`light` / `dark` / `auto`，存储键 `theme`）与主题切换按钮，CodeTool、FullShot 与聚合版弹窗共用同一份实现。
- `@extory/shared/styles.css`：三个扩展共用的样式基础层（字体、选中态、键盘焦点、细滚动条、`prefers-reduced-motion` 动效降级）。在各包 `src/style/main.css` 中紧跟 `@import 'tailwindcss'` 之后引入；共享 UI 组件目录通过 `@source` 纳入 Tailwind 扫描范围。
- `@extory/shared/build`：构建工具，供各包的 `scripts/` 与 `vite.config.ts` 使用：
  - `createBuildContext`：统一路径与环境判断；
  - `writeManifest`：输出 `manifest.json`；
  - `runPrepare`：复制静态资源 / background / content scripts，开发模式下生成热更新入口；
  - `mergeManifests`：合并多个 manifest 片段。

### manifest 合并规则

聚合版通过 `mergeManifests(base, ...fragments)` 将各功能包的片段合并：

| 字段 | 合并方式 |
| --- | --- |
| `permissions` / `host_permissions` / `optional_permissions` | 并集去重 |
| `content_scripts` / `web_accessible_resources` | 数组拼接 |
| `commands` / `icons` | 对象浅合并（同 key 后者覆盖） |
| 其他单值字段（`action`、`background` 等） | 值冲突时直接报错，避免静默覆盖 |

聚合版后台由 `apps/combined/src/background/index.js` 统一组装：`onInstalled` 时只清理一次右键菜单，再依次调用各功能导出的 `installMenus` 重建，避免独立版本中的重复清理。

### 自定义新标签页开关

自定义新标签页不使用 manifest 的 `chrome_url_overrides`（该字段是静态配置，无法在运行时关闭），而是由 background 监听 `chrome.tabs.onCreated`：当新建的标签页是浏览器默认新标签页（`chrome://newtab/`、`edge://newtab/`、`about:newtab` 等）且开关为开启时，把它导航到扩展的新标签页；开关关闭时不做处理，使用浏览器默认新标签页。

开关存储在 `chrome.storage.local` 的 `newtab:enabled`，缺省为开启，可在以下位置切换：

- 聚合版 / QiuyeTab 的扩展弹窗；
- 新标签页的设置面板 → 布局设置 → 新标签页。

> 关闭后仍可通过扩展弹窗重新开启；开启状态下新建标签页会先短暂显示浏览器默认页再跳转到自定义页面。

### 主题

主题模式（浅色 / 深色 / 跟随系统）存储在 `chrome.storage.local` 的 `theme`，通过 `document.documentElement` 上的 `dark` 类切换样式，与 Tailwind 的 `@custom-variant dark` 配合。主题切换按钮与逻辑统一由 `@extory/shared` 提供。

## 许可证

本项目基于 [Apache License 2.0](LICENSE) 开源，仓库内所有包统一使用 Apache-2.0。
