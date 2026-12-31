import { create } from 'zustand'
import { useEffect } from 'react'
import { statsApi } from '@/lib/api'
import { formatRelative, pluralize } from '@/lib/format'
import { useLibrary } from '@/store/library'
import type { Build, LoaderType } from '@/types'
import type { LiveModpack, LiveProject } from '../../electron/preload/index'

import { T, locale } from '@/lib/t'
const LOADER_MAP: Record<string, LoaderType> = {
  Fabric: 'Fabric',
  Forge: 'Forge',
  NeoForge: 'NeoForge',
  Quilt: 'Quilt',
  Vanilla: 'Vanilla'
}

const LOADER_ORDER: LoaderType[] = ['Fabric', 'Forge', 'NeoForge', 'Quilt', 'Vanilla']

function accentOf(id: string, color: number | null): [string, string] {
  if (color !== null && Number.isFinite(color)) {
    const hex = `#${(color & 0xffffff).toString(16).padStart(6, '0')}`
    return [hex, `${hex}b0`]
  }
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 360
  return [`hsl(${hash} 62% 58%)`, `hsl(${(hash + 38) % 360} 58% 44%)`]
}


function newestVersion(versions: string[]): string {
  if (!versions.length) return '-'
  const parse = (v: string): number[] =>
    v
      .split(/[.-]/)
      .map((n) => (/^\d+$/.test(n) ? Number(n) : 0))
  return [...versions].sort((a, b) => {
    const pa = parse(a)
    const pb = parse(b)
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const x = pa[i] ?? 0
      const y = pb[i] ?? 0
      if (x !== y) return x - y
    }
    return 0
  }).pop() as string
}


function russianSummary(pack: LiveModpack): string {
  const loader = pack.loader
  const version = newestVersion(pack.gameVersions)
  const parts = [T('Сборка на {loader}', { loader })]
  if (version !== '-') parts.push(T('для Minecraft {version}', { version }))
  if (pack.mods !== null) parts.push(pluralize(pack.mods, [T('мод'), T('мода'), T('модов')]))
  parts.push(T('{v} скачиваний', { v: pack.downloads.toLocaleString(locale()) }))
  return T('{v}. Обновлена {v2}.', { v: parts.join(', '), v2: formatRelative(pack.updatedAt) })
}

function toCatalogBuild(pack: LiveModpack): Build {
  return {
    id: pack.id,
    name: pack.title,
    author: pack.author,
    loader: LOADER_MAP[pack.loader] ?? 'Vanilla',
    mcVersion: newestVersion(pack.gameVersions),
    mods: pack.mods,
    downloads: pack.downloads,
    follows: pack.follows,
    updatedAt: formatRelative(pack.updatedAt),
    description: russianSummary(pack),

    original: pack.description,
    tags: pack.gameVersions.slice(-3).reverse(),
    accent: accentOf(pack.id, pack.color),
    iconSeed: 0,
    iconUrl: pack.iconUrl,
    slug: pack.slug,
    installed: false,
    favourite: false,
    live: true
  }
}


export const EMPTY_BUILD: Build = {
  id: 'empty',
  name: T('Сборок пока нет'),
  author: 'Aeterna',
  loader: 'Vanilla',
  mcVersion: '-',
  mods: null,
  downloads: null,
  follows: null,
  updatedAt: '-',
  description: T('Создай сборку в разделе «Сборки» или скачай готовую - она появится здесь.'),
  tags: [],
  accent: ['#ffffff', '#808080'],
  iconSeed: 0,
  iconUrl: null,
  installed: false,
  favourite: false,
  live: false
}

interface StatsStore {
  modpacks: Build[]
  projects: Record<string, LiveProject>
  loading: boolean
  warning: string | null
  fetchedAt: number
  ensure: (force?: boolean) => Promise<void>
  ensureProjects: (slugs: string[], force?: boolean) => Promise<void>
}

export const useStats = create<StatsStore>()((set, get) => ({
  modpacks: [],
  projects: {},
  loading: false,
  warning: null,
  fetchedAt: 0,

  ensure: async (force = false) => {
    if (get().loading) return
    set({ loading: true })
    try {
      const reply = await statsApi.modpacks(force)
      set({
        modpacks: (reply.data ?? []).map(toCatalogBuild),
        loading: false,
        warning: reply.warning ?? null,
        fetchedAt: reply.fetchedAt ?? 0
      })
    } catch (err) {
      set({
        loading: false,
        warning: err instanceof Error ? err.message : String(err)
      })
    }
  },

  ensureProjects: async (slugs, force = false) => {
    const wanted = slugs.filter(Boolean)
    if (!wanted.length) return
    try {
      const reply = await statsApi.projects(wanted, force)
      set((s) => ({
        projects: { ...s.projects, ...(reply.data ?? {}) },
        warning: reply.warning ?? s.warning
      }))
    } catch (err) {
      set((s) => ({
        warning: err instanceof Error ? err.message : s.warning
      }))
    }
  }
}))


export function useCatalogBuilds(): {
  builds: Build[]
  loading: boolean
  warning: string | null
  refresh: () => void
} {
  const modpacks = useStats((s) => s.modpacks)
  const loading = useStats((s) => s.loading)
  const warning = useStats((s) => s.warning)
  const ensure = useStats((s) => s.ensure)
  const flags = useLibrary((s) => s.buildFlags)

  const builds = modpacks.map((b) => {
    const local = flags[b.id]
    return local
      ? { ...b, installed: local.installed, favourite: local.favourite }
      : b
  })

  return {
    builds,
    loading,
    warning,
    refresh: () => void ensure(true)
  }
}


export function useAvailableLoaders(): LoaderType[] {
  const modpacks = useStats((s) => s.modpacks)
  const present = new Set(modpacks.map((b) => b.loader))
  return LOADER_ORDER.filter((l) => present.has(l))
}


export function useModStats(slugs: string[]): Record<string, LiveProject> {
  const projects = useStats((s) => s.projects)
  const ensureProjects = useStats((s) => s.ensureProjects)

  const unique = [...new Set(slugs.filter((s): s is string => Boolean(s)))]
  const key = unique.join(',')

  useEffect(() => {
    if (unique.length) void ensureProjects(unique)
  }, [key])

  return projects
}
