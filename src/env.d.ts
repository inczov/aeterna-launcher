import type { AeternaApi } from '../electron/preload/index'

declare global {
  interface Window {

    aeterna?: AeternaApi
  }
}

export {}