import { app } from 'electron'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchJson, pool } from '../util/http'

import { T } from '../util/t'
const MODRINTH = 'https://api.modrinth.com/v2'

const TTL_MS = 20 * 60 * 1000

const DETAIL_LIMIT = 12

export interface LiveModpack {
  id: string
  slug: string
  title: string
  author: string
  description: string

  loader: string

  gameVersions: string[]

  downloads: number

  follows: number

  mods: number | null
  iconUrl: string | null

  color: number | null
  updatedAt: string
}

export interface LiveProject {
  id: string
  slug: string
  title: string
  author: string
  description: string
  downloads: number
  follows: number
  iconUrl: string | null
  updatedAt: string

  latestVersion: string | null

  mods: number | null

  categories: string[]
}

export interface StatsResult<T> {
  ok: boolean
  data: T
  fetchedAt: number

  warning?: string
}

interface CacheFile {
  fetchedAt: number
  modpacks: LiveModpack[]
  projects: Record<string, LiveProject>
}

const cachePath = (): string => join(app.getPath('userData'), 'stats.json')

let cache: CacheFile | null = null

async function loadCache(): Promise<CacheFile> {
  if (cache) return cache
  try {
    const raw = JSON.parse(await readFile(cachePath(), 'utf8')) as Partial<CacheFile>
    cache = {
      fetchedAt: raw.fetchedAt ?? 0,
      modpacks: raw.modpacks ?? [],
      projects: raw.projects ?? {}
    }
  } catch {
    cache = { fetchedAt: 0, modpacks: [], projects: {} }
  }
  return cache
}

async function saveCache(next: CacheFile): Promise<void> {
  cache = next
  try {
    await mkdir(app.getPath('userData'), { recursive: true })
    await writeFile(cachePath(), JSON.stringify(next), 'utf8')
  } catch {

  }
}

interface ModrinthHit {
  project_id: string
  slug: string
  title: string
  description: string
  author: string
  organization?: string
  categories: string[]
  versions: string[]
  downloads: number
  follows: number

  followers?: number
  icon_url: string | null
  color: number | null
  date_modified: string

  updated?: string
  latest_version: string
}

interface ModrinthVersion {
  id: string
  name: string
  version_number: string
  downloads: number
  dependencies: { project_id: string | null; version_id: string | null }[]
  game_versions: string[]
  loaders: string[]
  date_published: string
}

const LOADER_BY_CATEGORY: Record<string, string> = {
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge',
  quilt: 'Quilt',
  liteloader: 'LiteLoader',
  bukkit: 'Bukkit',
  paper: 'Paper'
}

function loaderOf(categories: string[]): string {
  for (const c of categories) {
    const found = LOADER_BY_CATEGORY[c.toLowerCase()]
    if (found) return found
  }
  return 'Vanilla'
}

async function fetchModpacks(): Promise<LiveModpack[]> {
  const facets = encodeURIComponent(JSON.stringify([['project_type:modpack']]))

  const url = `${MODRINTH}/search?facets=${facets}&sort=downloads&limit=40`

  const res = await fetchJson<{ hits: ModrinthHit[] }>(url)
  const hits = res.hits ?? []

  const packs: LiveModpack[] = hits.map((h) => ({
    id: h.project_id,
    slug: h.slug,
    title: h.title,
    author: h.organization || h.author,
    description: h.description ?? '',
    loader: loaderOf(h.categories),
    gameVersions: h.versions ?? [],
    downloads: h.downloads ?? 0,
    follows: h.follows ?? 0,
    mods: null,
    iconUrl: h.icon_url,
    color: h.color ?? null,
    updatedAt: h.date_modified
  }))


  await pool(
    packs.slice(0, DETAIL_LIMIT),
    4,
    async (pack: LiveModpack, index: number) => {
      const hit = hits[index]
      if (!hit?.latest_version) return
      try {
        const version = await fetchJson<ModrinthVersion>(
          `${MODRINTH}/version/${hit.latest_version}`
        )
        pack.mods = version.dependencies?.length ?? 0
      } catch {
        pack.mods = null
      }
    }
  )

  return packs
}


async function fetchProjects(slugs: string[]): Promise<Record<string, LiveProject>> {
  if (!slugs.length) return {}

  const ids = encodeURIComponent(JSON.stringify(slugs))
  const res = await fetchJson<ModrinthHit[]>(`${MODRINTH}/projects?ids=${ids}`)

  const out: Record<string, LiveProject> = {}
  for (const p of res ?? []) {

    if (!p || typeof p.downloads !== 'number' || !p.slug) continue
    out[p.slug] = {
      id: p.project_id,
      slug: p.slug,
      title: p.title,

      author: p.organization ?? p.author ?? p.project_id,
      description: p.description ?? '',
      downloads: p.downloads ?? 0,
      follows: p.follows ?? p.followers ?? 0,
      iconUrl: p.icon_url,
      updatedAt: p.date_modified ?? p.updated ?? '',
      latestVersion: null,
      mods: null,
      categories: p.categories ?? []
    }
  }


  await pool(Object.keys(out), 4, async (slug) => {
    try {
      const versions = await fetchJson<{
        version_number: string
        dependencies: unknown[]
      }[]>(`${MODRINTH}/project/${slug}/version`)
      const first = versions?.[0]
      if (!first) return
      out[slug].latestVersion = first.version_number ?? null
      out[slug].mods = first.dependencies?.length ?? null
    } catch {
    }
  })

  return out
}






export async function getModpacks(force = false): Promise<StatsResult<LiveModpack[]>> {
  const current = await loadCache()

  if (!force && current.modpacks.length && Date.now() - current.fetchedAt < TTL_MS) {
    return { ok: true, data: current.modpacks, fetchedAt: current.fetchedAt }
  }

  try {
    const modpacks = await fetchModpacks()
    const projects = await fetchProjects(Object.keys(current.projects))
    await saveCache({ fetchedAt: Date.now(), modpacks, projects })
    return { ok: true, data: modpacks, fetchedAt: Date.now() }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (current.modpacks.length) {
      return {
        ok: false,
        data: current.modpacks,
        fetchedAt: current.fetchedAt,
        warning: T('Показаны последние сохранённые данные: {message}', { message })
      }
    }
    return { ok: false, data: [], fetchedAt: 0, warning: message }
  }
}


export async function getProjects(
  slugs: string[],
  force = false
): Promise<StatsResult<Record<string, LiveProject>>> {
  const current = await loadCache()
  const wanted = [...new Set(slugs.filter(Boolean))]

  const fresh =
    !force &&
    current.fetchedAt > 0 &&
    Date.now() - current.fetchedAt < TTL_MS &&
    wanted.every((s) => current.projects[s])

  if (fresh) {
    return { ok: true, data: current.projects, fetchedAt: current.fetchedAt }
  }

  try {
    const projects = await fetchProjects(wanted)
    await saveCache({
      fetchedAt: Date.now(),
      modpacks: current.modpacks,
      projects: { ...current.projects, ...projects }
    })
    return { ok: true, data: projects, fetchedAt: Date.now() }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)

    const cached: Record<string, LiveProject> = {}
    for (const slug of wanted) {
      if (current.projects[slug]) cached[slug] = current.projects[slug]
    }
    return {
      ok: false,
      data: cached,
      fetchedAt: current.fetchedAt,
      warning: message
    }
  }
}







export interface CatalogHit {
  id: string
  slug: string
  title: string

  author: string
  description: string

  projectType: string

  loaders: string[]

  gameVersions: string[]
  downloads: number
  follows: number
  iconUrl: string
  updatedAt: string
}

export interface CatalogQuery {
  query: string

  projectType: string

  loaders: string[]

  gameVersion: string

  sort: string
  offset: number
  limit: number
}


export const CATALOG_TYPES = [
  'mod',
  'modpack',
  'resourcepack',
  'shader',
  'datapack'
] as const


const LOADER_CATEGORIES = new Set([
  'fabric',
  'forge',
  'neoforge',
  'quilt'
])


const SEARCH_TTL_MS = 5 * 60 * 1000
const searchCache = new Map<string, { at: number; hits: CatalogHit[]; total: number }>()


const SEARCH_CACHE_MAX = 60

export async function searchCatalog(q: CatalogQuery): Promise<{ hits: CatalogHit[]; total: number }> {
  const normalized: CatalogQuery = {
    query: q.query?.trim() ?? '',
    projectType: q.projectType ?? '',
    loaders: Array.isArray(q.loaders) ? q.loaders.filter((l) => typeof l === 'string') : [],
    gameVersion: q.gameVersion ?? '',


    sort:
      q.sort === 'relevance' && !q.query?.trim() ? 'downloads' : (q.sort ?? 'downloads'),
    offset: Math.max(0, Math.floor(q.offset ?? 0)),
    limit: Math.min(40, Math.max(1, Math.floor(q.limit ?? 20)))
  }

  const key = JSON.stringify(normalized)
  const cached = searchCache.get(key)
  if (cached && Date.now() - cached.at < SEARCH_TTL_MS) return { hits: cached.hits, total: cached.total }

  const facets: string[][] = []
  const types = normalized.projectType ? [normalized.projectType] : [...CATALOG_TYPES]
  facets.push(types.map((t) => `project_type:${t}`))
  if (normalized.loaders.length) facets.push(normalized.loaders.map((l) => `categories:${l}`))
  if (normalized.gameVersion) facets.push([`versions:${normalized.gameVersion}`])

  const url =
    `${MODRINTH}/search` +
    `?query=${encodeURIComponent(normalized.query)}` +
    `&facets=${encodeURIComponent(JSON.stringify(facets))}` +
    `&index=${encodeURIComponent(normalized.sort)}` +
    `&limit=${normalized.limit}` +
    `&offset=${normalized.offset}`

  const res = await fetchJson<{
    hits: {
      project_id: string
      slug: string
      title: string
      description: string
      author: string
      project_type: string
      categories: string[]
      versions: string[]
      downloads: number
      follows: number
      icon_url: string
      date_modified: string
    }[]
    total_hits: number
  }>(url)

  const hits: CatalogHit[] = (res.hits ?? []).map((h) => ({
    id: h.project_id,
    slug: h.slug,
    title: h.title,
    author: h.author ?? '',
    description: h.description ?? '',
    projectType: h.project_type ?? '',
    loaders: (h.categories ?? []).filter((c) => LOADER_CATEGORIES.has(c)),
    gameVersions: h.versions ?? [],
    downloads: h.downloads ?? 0,
    follows: h.follows ?? 0,
    iconUrl: h.icon_url ?? '',
    updatedAt: h.date_modified ?? ''
  }))


  if (normalized.offset === 0) {
    if (searchCache.size >= SEARCH_CACHE_MAX) searchCache.clear()
    searchCache.set(key, { at: Date.now(), hits, total: res.total_hits ?? 0 })
  }

  return { hits, total: res.total_hits ?? 0 }
}






export interface ProjectPage {
  id: string
  slug: string
  title: string
  author: string
  description: string

  body: string
  projectType: string
  loaders: string[]
  gameVersions: string[]
  downloads: number
  follows: number
  iconUrl: string
  gallery: { url: string; name: string; featured: boolean }[]
  license: string
  sourceUrl: string
  issuesUrl: string
  wikiUrl: string
  published: string
  updated: string

  clientSide: string
  serverSide: string
  latestVersion: {
    versionNumber: string
    published: string
    changelog: string
    gameVersions: string[]
    loaders: string[]
    downloads: number
  } | null
}


interface ModrinthProject {
  id: string
  slug: string
  title: string
  description: string
  body: string
  project_type: string
  categories: string[]
  game_versions: string[]
  loaders: string[]
  downloads: number

  followers: number
  icon_url: string | null
  license: { id: string; name: string } | null
  source_url: string | null
  issues_url: string | null
  wiki_url: string | null
  client_side: string | null
  server_side: string | null
  published: string
  updated: string
  gallery: { id: string; title: string; url: string; featured: boolean }[]
}


interface ModrinthVersion {
  id: string
  name: string
  version_number: string
  changelog: string
  date_published: string
  downloads: number
  game_versions: string[]
  loaders: string[]
}


const PAGE_TTL_MS = 10 * 60 * 1000
const pageCache = new Map<string, { at: number; page: ProjectPage }>()

export async function getProjectPage(slug: string): Promise<ProjectPage> {
  const cached = pageCache.get(slug)
  if (cached && Date.now() - cached.at < PAGE_TTL_MS) return cached.page

  const id = encodeURIComponent(slug)
  const project = await fetchJson<ModrinthProject>(`${MODRINTH}/project/${id}`)


  let versions: ModrinthVersion[] = []
  try {
    versions = await fetchJson<ModrinthVersion[]>(`${MODRINTH}/project/${id}/version`)
  } catch {
    versions = []
  }

  const latest = [...versions].sort((a, b) => b.date_published.localeCompare(a.date_published))[0]



  let author = ''
  try {
    const search = await fetchJson<{ hits: { slug: string; author: string }[] }>(
      `${MODRINTH}/search?query=${encodeURIComponent(slug)}&limit=5`
    )
    author = search.hits?.find((h) => h.slug === slug)?.author ?? ''
  } catch {
    author = ''
  }

  const page: ProjectPage = {
    id: project.id,
    slug: project.slug,
    title: project.title,
    author,
    description: project.description ?? '',
    body: project.body ?? '',
    projectType: project.project_type ?? '',
    loaders: project.loaders ?? [],
    gameVersions: project.game_versions ?? [],
    downloads: project.downloads ?? 0,
    follows: project.followers ?? 0,
    iconUrl: project.icon_url ?? '',
    gallery: (project.gallery ?? []).map((g) => ({
      url: g.url,
      name: g.title ?? '',
      featured: !!g.featured
    })),
    license: project.license?.name || project.license?.id || '',
    sourceUrl: project.source_url ?? '',
    issuesUrl: project.issues_url ?? '',
    wikiUrl: project.wiki_url ?? '',
    published: project.published ?? '',
    updated: project.updated ?? '',
    clientSide: project.client_side ?? '',
    serverSide: project.server_side ?? '',
    latestVersion: latest
      ? {
          versionNumber: latest.version_number || latest.name,
          published: latest.date_published,
          changelog: latest.changelog ?? '',
          gameVersions: latest.game_versions ?? [],
          loaders: latest.loaders ?? [],
          downloads: latest.downloads ?? 0
        }
      : null
  }

  if (pageCache.size >= 40) pageCache.clear()
  pageCache.set(slug, { at: Date.now(), page })
  return page
}

