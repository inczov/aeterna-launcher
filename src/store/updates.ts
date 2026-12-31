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
}

export const useUpdates = create<UpdatesStore>()((set) => ({
  checking: false,
  downloading: false,
  downloaded: false,
  percent: 0,
  info: null,
  latest: null,
  error: null,
  checked: false,

  listen: () => {
    const off = updaterApi.subscribe((event: UpdateEvent) => {
      switch (event.type) {
        case 'checking':
          set({ checking: true, error: null, checked: true })
          break
        case 'release':
          set({ latest: event.info })
          break
        case 'not-available':
          set({ checking: false, downloading: false, downloaded: false, percent: 0, info: null, checked: true })
          break
        case 'available':
          set({ checking: false, info: event.info, error: null, checked: true })
          break
        case 'progress':
          set({ downloading: true, percent: event.percent })
          break
        case 'downloaded':
          set({ downloading: false, downloaded: true, percent: 100, info: event.info, checked: true })
          break
        case 'error':
          set({ checking: false, downloading: false, error: event.message, checked: true })
          break
        case 'unsupported':
          set({ checking: false, downloading: false, error: event.message, checked: true })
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
    set({ checking: true, error: null })
    await updaterApi.check()
  },

  download: async () => {
    set({ downloading: true, percent: 0, error: null })
    await updaterApi.download()
  },

  install: async () => {
    await updaterApi.install()
  }
}))

export const hasUpdate = (s: UpdatesStore): boolean => Boolean(s.info) && !s.downloaded
