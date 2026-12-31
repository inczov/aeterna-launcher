import { create } from 'zustand'
import { gameApi } from '@/lib/api'
import { useSettings } from '@/store/settings'
import type { Instance } from '@/types'

import { T } from '@/lib/t'
interface InstancesStore {
  instances: Instance[]
  loading: boolean
  error: string | null

  dirOk: boolean | null
  refresh: () => Promise<void>
  create: (meta: {
    name: string
    versionId: string
    loader: string
    loaderVersion?: string
    mods: number
    modpack?: string
    iconUrl?: string | null
  }) => Promise<Instance | null>
  update: (
    id: string,
    patch: {
      name?: string
      versionId?: string
      loader?: string
      loaderVersion?: string
      memory?: number
      width?: number
      height?: number
      fullscreen?: boolean
    }
  ) => Promise<Instance | null>
  importFolder: (sourceDir: string, name?: string) => Promise<Instance | null>
  remove: (id: string) => Promise<boolean>
  duplicate: (id: string) => Promise<Instance | null>
  installModpack: (slug: string, iconUrl?: string | null) => Promise<Instance | null>
}

export const useInstances = create<InstancesStore>()((set, get) => ({
  instances: [],
  loading: false,
  error: null,
  dirOk: null,

  refresh: async () => {
    const gameDir = useSettings.getState().gameDir
    set({ loading: true })
    try {
      const reply = await gameApi.instances(gameDir)
      set({
        instances: reply.instances,
        dirOk: reply.dirOk,
        loading: false,
        error: null
      })
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err)
      })
    }
  },

  create: async (meta) => {
    const gameDir = useSettings.getState().gameDir
    const reply = await gameApi.createInstance(gameDir, meta)
    if (!reply.ok || !reply.instance) {
      set({ error: reply.message ?? T('Не удалось создать сборку') })
      return null
    }
    await get().refresh()
    return reply.instance
  },

  remove: async (id) => {
    const gameDir = useSettings.getState().gameDir
    const reply = await gameApi.deleteInstance(gameDir, id)
    if (!reply.ok) {
      set({ error: reply.message ?? T('Не удалось удалить сборку') })
      return false
    }
    await get().refresh()
    return true
  },

  update: async (id, patch) => {
    const gameDir = useSettings.getState().gameDir
    const reply = await gameApi.updateInstance(gameDir, id, patch)
    if (!reply.ok || !reply.instance) {
      set({ error: reply.message ?? T('Не удалось изменить сборку') })
      return null
    }
    await get().refresh()
    return reply.instance
  },

  duplicate: async (id) => {
    const gameDir = useSettings.getState().gameDir
    const reply = await gameApi.duplicateInstance(gameDir, id)
    if (!reply.ok || !reply.instance) {
      set({ error: reply.message ?? T('Не удалось дублировать сборку') })
      return null
    }
    await get().refresh()
    return reply.instance
  },

  importFolder: async (sourceDir, name) => {
    const gameDir = useSettings.getState().gameDir
    const reply = await gameApi.importInstance(gameDir, sourceDir, name)
    if (!reply.ok || !reply.instance) {
      set({ error: reply.message ?? T('Не удалось импортировать сборку') })
      return null
    }
    await get().refresh()
    return reply.instance
  },

  installModpack: async (slug, iconUrl) => {
    const gameDir = useSettings.getState().gameDir
    const reply = await gameApi.installModpack(gameDir, slug, iconUrl)
    if (!reply.ok || !reply.instance) {
      set({ error: reply.message ?? T('Не удалось установить сборку') })
      return null
    }
    await get().refresh()
    return reply.instance
  }
}))

export function pickActiveInstance(instances: Instance[]): Instance | null {
  const own = instances.filter((i) => !i.legacy)
  return own.find((i) => i.installed) ?? own[0] ?? null
}

export function useActiveInstance(): Instance | null {
  const instances = useInstances((s) => s.instances)
  const activeId = useSettings((s) => s.activeInstance)
  return (
    instances.find((i) => i.id === activeId && !i.legacy) ??
    pickActiveInstance(instances.filter((i) => !i.legacy)) ??
    instances[0] ??
    null
  )
}
