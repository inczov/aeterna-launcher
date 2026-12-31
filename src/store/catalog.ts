import { create } from 'zustand'
import { statsApi } from '@/lib/api'
import type { CatalogHit } from '../../electron/preload/index'

import { T } from '@/lib/t'
export type CatalogSort = 'relevance' | 'downloads' | 'follows' | 'updated' | 'newest'
export type CatalogView = 'grid' | 'list'

export const PAGE_SIZE = 20

interface CatalogStore {

  query: string

  projectType: string

  loaders: string[]

  gameVersion: string
  sort: CatalogSort
  view: CatalogView

  hits: CatalogHit[]
  total: number
  loading: boolean
  error: string | null

  setQuery: (q: string) => void
  setProjectType: (t: string) => void
  toggleLoader: (l: string) => void

  setLoaders: (list: string[]) => void
  setGameVersion: (v: string) => void
  setSort: (s: CatalogSort) => void
  setView: (v: CatalogView) => void

  reset: () => void

  load: (reset: boolean) => Promise<void>
}

let requestSeq = 0

export const useCatalog = create<CatalogStore>()((set, get) => ({
  query: '',
  projectType: 'all',
  loaders: [],
  gameVersion: 'all',
  sort: 'relevance',
  view: 'grid',

  hits: [],
  total: 0,
  loading: false,
  error: null,

  setQuery: (query) => {
    set({ query })
    void get().load(true)
  },

  setProjectType: (projectType) => {
    set({ projectType })
    void get().load(true)
  },

  toggleLoader: (l) => {
    const loaders = get().loaders.includes(l)
      ? get().loaders.filter((x) => x !== l)
      : [...get().loaders, l]
    set({ loaders })
    void get().load(true)
  },

  setLoaders: (list) => {
    set({ loaders: [...new Set(list)] })
    void get().load(true)
  },

  setGameVersion: (gameVersion) => {
    set({ gameVersion })
    void get().load(true)
  },

  setSort: (sort) => {
    set({ sort })
    void get().load(true)
  },

  setView: (view) => set({ view }),

  reset: () => {
    set({ query: '', projectType: 'all', loaders: [], gameVersion: 'all', sort: 'relevance' })
    void get().load(true)
  },

  load: async (reset) => {
    const state = get()
    const id = ++requestSeq
    const offset = reset ? 0 : state.hits.length

    set({ loading: true, error: null })

    const reply = await statsApi.search({
      query: state.query,
      projectType: state.projectType === 'all' ? '' : state.projectType,
      loaders: state.loaders,
      gameVersion: state.gameVersion === 'all' ? '' : state.gameVersion,
      sort: state.sort,
      offset,
      limit: PAGE_SIZE
    })

    if (id !== requestSeq) return

    if (!reply.ok) {
      set({ loading: false, error: reply.warning ?? T('Каталог недоступен') })
      return
    }

    const hits = reset ? reply.hits : [...get().hits, ...reply.hits]
    set({
      hits,
      total: reply.total,
      loading: false,
      error: null
    })
  }
}))
