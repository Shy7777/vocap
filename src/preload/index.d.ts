import type { LexisApi } from '@shared/types'

declare global {
  interface Window {
    api: LexisApi
  }
}
