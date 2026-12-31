import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface BuildFlag {
  installed: boolean
  favourite: boolean
}

interface LibraryStore {
  buildFlags: Record<string, BuildFlag>
  toggleBuildFavourite: (id: string) => void
  setBuildInstalled: (id: string, value: boolean) => void
  reset: () => void
}

export const useLibrary = create<LibraryStore>()(
  persist(
    (set) => ({
      buildFlags: {},

      toggleBuildFavourite: (id) =>
        set((s) => {
          const current = s.buildFlags[id] ?? { installed: false, favourite: false }
          return {
            buildFlags: { ...s.buildFlags, [id]: { ...current, favourite: !current.favourite } }
          }
        }),

      setBuildInstalled: (id, value) =>
        set((s) => {
          const current = s.buildFlags[id] ?? { installed: false, favourite: false }
          return {
            buildFlags: { ...s.buildFlags, [id]: { ...current, installed: value } }
          }
        }),

      reset: () => set({ buildFlags: {} })
    }),
    {
      name: 'aeterna.library',
      version: 3,

      migrate: (state) => {
        const old = state as unknown as { builds?: unknown; mods?: unknown }
        delete old.builds
        delete old.mods
        return { buildFlags: {} } as unknown as LibraryStore
      }
    }
  )
)
