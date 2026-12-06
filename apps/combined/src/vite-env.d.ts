/// <reference types="vite/client" />

declare const __VERSION__: string
declare const __DEV__: boolean
declare const __NAME__: string
declare const __BUILD_TIME__: string

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const component: DefineComponent<object, object, any>
  export default component
}
