// 存储封装已下沉到 @extory/shared，此处保留 re-export 以兼容
// 既有的 '@/utils' barrel 导入路径（见 src/utils/index.ts）
export {
  getStorage,
  setStorage,
  getStorageValue,
  setStorageValue,
  createNamespacedStorage,
} from '@extory/shared'
