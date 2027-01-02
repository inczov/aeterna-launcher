import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { readJsonSafe } from '../util/http'
import { safeSegment } from '../util/safe-path'
import { normalizeLoader } from './loaders'

import { T } from '../util/t'
export interface InstanceMeta {

  name: string

  versionId: string

  loader: string

  loaderVersion?: string

  mods: number

  createdAt: number

  modpack?: string

  iconUrl?: string | null

  externalPath?: string
  iconBg?: string | null

  iconSymbol?: string | null

  lastLaunch?: number

  memory?: number

  width?: number

  height?: number

  fullscreen?: boolean
}

export interface InstanceInfo extends InstanceMeta {

  id: string

  dir: string

  installed: boolean

  legacy?: boolean
}

const META_FILE = 'instance.json'

const LOADER_FILE = 'loader.json'

export function instancesRoot(gameDir: string): string {
  return join(resolve(gameDir || '.'), 'instances')
}

export async function instancesDirExists(gameDir: string): Promise<boolean> {
  try {
    return (await stat(instancesRoot(gameDir))).isDirectory()
  } catch {
    return false
  }
}

export function instanceDir(gameDir: string, id: string): string {

  return join(instancesRoot(gameDir), safeSegment(id, 'build'))
}

export function resolveDir(gameDir: string, instanceId?: string | null): string {
  if (!instanceId) return resolve(gameDir || '.')
  return instanceDir(gameDir, instanceId)
}

export function uniqueInstanceId(taken: Iterable<string>, base: string): string {
  const names = new Set(taken)

  const clean = safeSegment(base, T('Сборка'))
  if (!names.has(clean)) return clean
  let n = 1
  while (names.has(`${clean}(${n})`)) n++
  return `${clean}(${n})`
}


export async function readInstanceMeta(dir: string): Promise<InstanceMeta | null> {
  try {
    const raw = await readFile(join(dir, META_FILE), 'utf8')
    const parsed = JSON.parse(raw) as Partial<InstanceMeta>
    return {
      name: parsed.name ?? T('Сборка'),
      versionId: parsed.versionId ?? '',
      loader: normalizeLoader(parsed.loader),
      loaderVersion: parsed.loaderVersion ?? '',
      mods: typeof parsed.mods === 'number' ? parsed.mods : 0,
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
      modpack: parsed.modpack,
      externalPath: typeof parsed.externalPath === 'string' ? parsed.externalPath : undefined,
      iconUrl: parsed.iconUrl ?? null,
      iconBg: typeof parsed.iconBg === 'string' && parsed.iconBg ? parsed.iconBg : null,
      iconSymbol: typeof parsed.iconSymbol === 'string' && parsed.iconSymbol ? parsed.iconSymbol : null,
      lastLaunch: typeof parsed.lastLaunch === 'number' ? parsed.lastLaunch : undefined,
      memory: typeof parsed.memory === 'number' ? parsed.memory : undefined,
      width: typeof parsed.width === 'number' ? parsed.width : undefined,
      height: typeof parsed.height === 'number' ? parsed.height : undefined,
      fullscreen: typeof parsed.fullscreen === 'boolean' ? parsed.fullscreen : undefined
    }
  } catch {
    return null
  }
}


export async function instanceHasGame(
  dir: string,
  versionId: string,
  loader?: string,
  dataDir?: string
): Promise<boolean> {
  if (!versionId) return false
  const root = dataDir && dataDir.trim() !== '' ? resolve(dataDir) : dir


  const roots = root === dir ? [root] : [root, dir]
  let jarFound = false
  for (const candidate of roots) {
    try {
      const files = await readdir(join(candidate, 'versions', versionId))
      if (files.some((f) => f.endsWith('.jar') && !f.endsWith('.part'))) {
        jarFound = true
        break
      }
    } catch {
    }
  }
  if (!jarFound) return false

  if (loader && loader !== 'Vanilla') {
    const profile = await stat(join(dir, LOADER_FILE)).catch(() => null)
    if (!profile) return false
  }
  return true
}


export async function listInstances(gameDir: string): Promise<InstanceInfo[]> {
  const root = instancesRoot(gameDir)
  let entries: string[]
  try {
    entries = await readdir(root, { withFileTypes: true })
      .then((dirs) => dirs.filter((d) => d.isDirectory()).map((d) => d.name))
  } catch {
    entries = []
  }

  const out: InstanceInfo[] = []
  for (const id of entries) {
    const dir = join(root, id)
    const meta = await readInstanceMeta(dir)
    if (!meta) continue
    out.push({
      ...meta,
      id,
      dir,
      installed: await instanceHasGame(dir, meta.versionId, meta.loader, gameDir)
    })
  }

  return out.sort((a, b) => b.createdAt - a.createdAt)
}




export async function createInstance(
  gameDir: string,
  meta: Omit<InstanceMeta, 'createdAt'> & { createdAt?: number }
): Promise<InstanceInfo> {
  const root = instancesRoot(gameDir)
  await mkdir(root, { recursive: true })

  const existing = await listInstances(gameDir)
  const id = uniqueInstanceId(
    existing.map((i) => i.id),
    meta.versionId || meta.name
  )
  const dir = join(root, id)
  await mkdir(join(dir, 'versions'), { recursive: true })
  await mkdir(join(dir, 'libraries'), { recursive: true })
  await mkdir(join(dir, 'assets'), { recursive: true })
  await mkdir(join(dir, 'natives'), { recursive: true })

  const full: InstanceMeta = {
    name: meta.name,
    versionId: meta.versionId,
    loader: meta.loader,
    loaderVersion: meta.loaderVersion ?? '',
    mods: meta.mods,
    createdAt: meta.createdAt ?? Date.now(),
    modpack: meta.modpack,
    iconUrl: meta.iconUrl ?? null
  }
  await writeFile(join(dir, META_FILE), JSON.stringify(full, null, 2), 'utf8')

  return { ...full, id, dir, installed: false }
}


export async function updateInstanceMeta(
  gameDir: string,
  id: string,
  patch: Partial<Omit<InstanceMeta, 'createdAt'>>
): Promise<InstanceInfo> {
  const dir = instanceDir(gameDir, id)
  const current = await readInstanceMeta(dir)
  if (!current) throw new Error(T('Сборка не найдена'))

  const next: InstanceMeta = { ...current, ...patch }
  await writeFile(join(dir, META_FILE), JSON.stringify(next, null, 2), 'utf8')
  return {
    ...next,
    id,
    dir,
    installed: await instanceHasGame(dir, next.versionId, next.loader, gameDir)
  }
}


export async function importInstanceFolder(
  gameDir: string,
  sourceDir: string,
  name?: string
): Promise<InstanceInfo> {
  const source = resolve(sourceDir)
  const root = instancesRoot(gameDir)
  await mkdir(root, { recursive: true })


  let versionId = ''
  try {
    const versions = await readdir(join(source, 'versions'), { withFileTypes: true })
    const dirs = versions.filter((d) => d.isDirectory()).map((d) => d.name)
    versionId =
      dirs.find((d) => !/^(fabric|quilt|forge|neoforge|optifine)/i.test(d)) ?? dirs[0] ?? ''
  } catch {
    versionId = ''
  }

  const loaderJson = await readJsonSafe<{ id?: string; inheritsFrom?: string }>(
    join(source, 'loader.json')
  )
  const loader: InstanceMeta['loader'] = loaderJson?.id?.startsWith('fabric')
    ? 'Fabric'
    : loaderJson?.id?.startsWith('quilt')
      ? 'Quilt'
      : 'Vanilla'

  const loaderVersion =
    loaderJson?.id?.match(/^(?:fabric|quilt)-loader-(.+?)-\d/)?.[1] ?? ''

  const existing = await listInstances(gameDir)
  const id = uniqueInstanceId(
    existing.map((i) => i.id),
    name?.trim() || versionId || source.split(/[\\/]/).filter(Boolean).pop() || T('Сборка')
  )
  const dir = join(root, id)




  const skip = new Set(['versions', 'libraries', 'assets', 'natives', 'logs', 'crash-reports'])
  await cp(source, dir, {
    recursive: true,
    force: true,
    filter: (src) => {
      const rel = relative(source, src)
      if (!rel) return true
      const top = rel.split(/[\\/]/)[0].toLowerCase()
      return !skip.has(top)
    }
  })

  const full: InstanceMeta = {
    name: name?.trim() || versionId || id,
    versionId,
    loader,
    loaderVersion,
    mods: await countMods(join(dir, 'mods')),
    createdAt: Date.now()
  }
  await writeFile(join(dir, META_FILE), JSON.stringify(full, null, 2), 'utf8')

  return {
    ...full,
    id,
    dir,
    installed: await instanceHasGame(dir, versionId, loader, gameDir)
  }
}


export async function duplicateInstance(gameDir: string, id: string): Promise<InstanceInfo> {
  const source = instanceDir(gameDir, id)
  const meta = await readInstanceMeta(source)
  if (!meta) throw new Error(T('Сборка не найдена'))

  const existing = await listInstances(gameDir)
  const newId = uniqueInstanceId(
    existing.map((i) => i.id),
    meta.name || id
  )
  const dir = join(instancesRoot(gameDir), newId)

  const skip = new Set(['versions', 'libraries', 'assets', 'natives', 'logs', 'crash-reports'])
  await cp(source, dir, {
    recursive: true,
    force: true,
    filter: (src) => {
      const rel = relative(source, src)
      if (!rel) return true
      const top = rel.split(/[\\/]/)[0].toLowerCase()
      return !skip.has(top)
    }
  })

  const full: InstanceMeta = {
    ...meta,
    name: T('{name} (копия)', { name: meta.name }),
    createdAt: Date.now(),
    lastLaunch: undefined
  }
  await writeFile(join(dir, META_FILE), JSON.stringify(full, null, 2), 'utf8')

  return {
    ...full,
    id: newId,
    dir,
    installed: await instanceHasGame(dir, full.versionId, full.loader, gameDir)
  }
}


async function countMods(dir: string): Promise<number> {
  try {
    const files = await readdir(dir)
    return files.filter((f) => f.endsWith('.jar') || f.endsWith('.jar.disabled')).length
  } catch {
    return 0
  }
}


export async function deleteInstance(gameDir: string, id: string): Promise<void> {
  const dir = instanceDir(gameDir, id)

  if (!dir.startsWith(instancesRoot(gameDir))) throw new Error(T('Некорректный инстанс'))
  await rm(dir, { recursive: true, force: true })
}


export async function cleanLegacyVersions(gameDir: string): Promise<{ removed: string[]; bytes: number }> {
  const root = resolve(gameDir || '.')
  const versionsDir = join(root, 'versions')
  const removed: string[] = []
  let bytes = 0

  let entries: string[] = []
  try {
    entries = await readdir(versionsDir, { withFileTypes: true })
      .then((dirs) => dirs.filter((d) => d.isDirectory()).map((d) => d.name))
  } catch {
    return { removed, bytes }
  }

  const used = new Set(
    (await listInstances(gameDir))
      .map((instance) => instance.versionId)
      .filter(Boolean)
  )

  for (const id of entries) {
    if (used.has(id)) continue
    if (/^(fabric|quilt|forge|neoforge|optifine)-/i.test(id)) continue

    const dir = join(versionsDir, id)
    bytes += await dirSize(dir)
    await rm(dir, { recursive: true, force: true })
    removed.push(id)
  }

  return { removed, bytes }
}


async function dirSize(path: string): Promise<number> {
  let total = 0
  let entries: { name: string; isDirectory: () => boolean }[]
  try {
    entries = await readdir(path, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const entry of entries) {
    const full = join(path, entry.name)
    try {
      if (entry.isDirectory()) {
        total += await dirSize(full)
      } else {
        total += (await stat(full)).size
      }
    } catch {
    }
  }
  return total
}
