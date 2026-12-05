/**
 * @extory/shared 构建工具
 *
 * 供各扩展包的 scripts/ 目录（经 esno 运行）与 vite.config.ts 使用。
 */

export {
  port,
  isDev,
  isFirefox,
  createBuildContext,
  log,
  type BuildContext,
} from './context'
export {
  writeManifest,
  mergeManifests,
  type ManifestFragment,
} from './manifest'
export { runPrepare, type PrepareOptions } from './prepare'
