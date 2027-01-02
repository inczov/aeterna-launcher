import { create } from 'zustand'
import { updaterApi } from '@/lib/api'
import type { UpdateEvent, UpdateState } from '../../shared/update'

interface UpdatesStore extends UpdateState {

  checked: boolean

  listen: () => () => void

  refresh: () => Promise<void>

  check: () => Promise<void>

  download: () => Promise<void>

  install: () => Promise<void>

  autoInstall: boolean
}

export const useUpdates = create<UpdatesStore>()((set) => ({
  checking: false,
  downloading: false,
  downloaded: false,
  installing: false,
  percent: 0,
  info: null,
  latest: null,
  error: null,
  checked: false,
  autoInstall: false,

  listen: () => {
    const get = (): UpdatesStore => useUpdates.getState()
    const off = updaterApi.subscribe((event: UpdateEvent) => {
      switch (event.type) {
        case 'checking':
          set({ checking: true, error: null, checked: true })
          break
        case 'release':
          set({ latest: event.info })
          break
        case 'not-available':
          set({ checking: false, downloading: false, downloaded: false, installing: false, percent: 0, info: null, checked: true, autoInstall: false })
          break
        case 'available':
          set({ checking: false, downloaded: false, info: event.info, error: null, checked: true, autoInstall: false, installing: false })
          break
        case 'progress':
          set({ downloading: true, percent: event.percent })
          break
        case 'downloaded':
          set({ downloading: false, downloaded: true, percent: 100, info: event.info, checked: true })
          if (get().autoInstall) {
            set({ autoInstall: false, installing: true })
            void get().install()
          }
          break
        case 'error':
          set({ checking: false, downloading: false, downloaded: false, installing: false, error: event.message, checked: true, autoInstall: false })
          break
        case 'unsupported':
          set({ checking: false, downloading: false, downloaded: false, installing: false, error: event.message, checked: true, autoInstall: false })
          break
      }
    })
    return off
  },

  refresh: async () => {
    const state = await updaterApi.state()
    set({ ...state, checked: true })
  },

  check: async () => {
    set({ checking: true, error: null, installing: false })
    await updaterApi.check()
  },

  download: async () => {
    set({ downloading: true, percent: 0, error: null, autoInstall: true })
    await updaterApi.download()
  },

  install: async () => {
    set({ installing: true })
    await updaterApi.install()
  }
}))

export const hasUpdate = (s: UpdatesStore): boolean => Boolean(s.info) && !s.downloaded
