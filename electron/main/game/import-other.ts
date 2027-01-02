import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { copyFile, cp, lstat, readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app } from 'electron'
import { T } from '../util/t'
import { safeJoin } from '../util/safe-path'
import { normalizeLoader } from './loaders'
import {
  createInstance, deleteInstance,
  instancesRoot,
  updateInstanceMeta
} from './instances'

export type ExternalLauncherId = 'prism' | 'multimc' | 'atlauncher' | 'modrinth' | 'curseforge' | 'custom'

export interface ExternalBuild {
  id: string
  launcher: ExternalLauncherId
  name: string
  path: string
  version: string
  loader: string
  mods: number
  icon?: string | null
  valid: boolean
}

export interface ExternalLauncher {
  id: ExternalLauncherId
  name: string
  path: string
  found: boolean
  builds: ExternalBuild[]
}

interface ParsedBuild {
  name: string
  version: string
  loader: string
  mods: number
  icon?: string
  valid: boolean
}

interface MmcPack {
  components?: { uid?: string; version?: string }[]
}

interface AtInstanceJson {
  name?: string
  version?: string | {
    version?: string
    minecraftVersion?: string
    loader?: { type?: string; name?: string } | string
    type?: string
  }
  minecraftVersion?: string
  gameVersion?: string
  loader?: { type?: string; name?: string; id?: string } | string
}

interface ModrinthIndex {
  name?: string
  gameVersion?: string
  versionId?: string
  dependencies?: Record<string, string>
}

interface ModrinthProfile {
  name?: string
  game_version?: string
  gameVersion?: string
  loader?: string
  icon?: string
}

interface CfManifest {
  name?: string
  minecraft?: {
    version?: string
    modLoaders?: { id?: string; primary?: boolean }[]
  }
}

interface VersionFile {
  id?: string
  inheritsFrom?: string
}

const MAX_SCAN_ENTRIES = 500
const ICON_NAMES = ['icon.png', 'Icon.png', 'folder.jpg', 'folder.png', 'icon.jpg', 'icon.webp']
const MOD_EXTS = ['.jar', '.zip', '.jar.disabled']

const COPY_DIRS = new Set([
  'mods', 'config', 'configs', 'defaultconfigs', 'resourcepacks', 'shaderpacks',
  'saves', 'maps', 'screenshots', 'patches', 'addons', 'server-resource-packs'
])

const COPY_FILES = new Set([
  'options.txt', 'optionsof.txt', 'servers.dat', 'hotbar.nbt',
  'icon.png', 'folder.jpg', 'folder.png', 'icon.jpg', 'icon.webp'
])


const MC_VERSION_RE = /\b1\.\d{1,3}(?:\.\d{1,3})?\b/

function appPath(name: 'appData' | 'documents' | 'home', fallback: string): string {
  try {
    const value = app.getPath(name)
    if (value) return value
  } catch {
  }
  return fallback
}

function isDirSync(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function isFileSync(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function readTextSync(path: string): string | null {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}

function readJsonSync<T>(text: string | null): T | null {
  if (text === null) return null
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

function readIni(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const pos = line.indexOf('=')
    if (pos <= 0) continue
    const key = line.slice(0, pos).trim().toLowerCase()
    const value = line.slice(pos + 1).trim().replace(/^["']|["']$/g, '')
    out[key] = value
  }
  return out
}

function listDirsSync(root: string): string[] {
  try {
    return readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
  } catch {
    return []
  }
}

function countModsSync(dir: string): number {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && MOD_EXTS.some((ext) => e.name.toLowerCase().endsWith(ext)))
      .length
  } catch {
    return 0
  }
}

async function countModsAsync(dir: string): Promise<number> {
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    return entries.filter((e) => e.isFile() && MOD_EXTS.some((ext) => e.name.toLowerCase().endsWith(ext))).length
  } catch {
    return 0
  }
}

function nestedMinecraftDirSync(dir: string): string | undefined {
  const hidden = safeJoin(dir, '.minecraft')
  if (hidden && isDirSync(hidden)) return hidden
  const nested = safeJoin(dir, 'minecraft')
  return nested && isDirSync(nested) ? nested : undefined
}

function modsCountInRoots(roots: string[]): number {
  let count = 0
  for (const root of roots) {
    count = Math.max(count, countModsSync(join(root, 'mods')))
  }
  return count
}

function findIconSync(roots: string[]): string | undefined {
  for (const root of roots) {
    for (const name of ICON_NAMES) {
      const candidate = safeJoin(root, name)
      if (candidate && isFileSync(candidate)) return candidate
    }
  }
  return undefined
}

function pickVersion(...values: (string | undefined | null)[]): string {
  for (const raw of values) {
    if (!raw) continue
    const match = MC_VERSION_RE.exec(String(raw))
    if (match) return match[0]
  }
  return ''
}

function loaderFromId(raw: string | undefined | null): string {
  const text = String(raw ?? '').toLowerCase()
  if (text.includes('fabric')) return 'Fabric'
  if (text.includes('quilt')) return 'Quilt'
  if (text.includes('neoforge') || text.includes('neoforged')) return 'NeoForge'
  if (text.includes('forge')) return 'Forge'
  return 'Vanilla'
}

function dedupePaths(paths: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of paths) {
    const path = resolve(raw)
    const key = process.platform === 'win32' ? path.toLowerCase() : path
    if (seen.has(key)) continue
    seen.add(key)
    out.push(path)
  }
  return out
}

function isInside(base: string, candidate: string): boolean {
  const root = resolve(base)
  const target = resolve(candidate)
  const rel = relative(root, target)
  return Boolean(rel) && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

function parseMmcBuild(dir: string, iconsDir?: string): ParsedBuild | null {
  const packRaw = readTextSync(join(dir, 'mmc-pack.json'))
  const cfgRaw = readTextSync(join(dir, 'instance.cfg'))
  if (packRaw === null && cfgRaw === null) return null

  const pack = readJsonSync<MmcPack>(packRaw)
  const cfg = readIni(cfgRaw ?? '')
  let version = ''
  let loader = 'Vanilla'

  for (const comp of pack?.components ?? []) {
    const uid = String(comp.uid ?? '').toLowerCase()
    const ver = String(comp.version ?? '')
    if (uid === 'net.minecraft' || uid.endsWith('.minecraft')) {
      version = pickVersion(ver) || version
    }
    if (uid.includes('fabric')) loader = 'Fabric'
    else if (uid.includes('quilt')) loader = 'Quilt'
    else if (uid.includes('neoforge') || uid.includes('neoforged')) loader = 'NeoForge'
    else if (uid.includes('forge')) loader = 'Forge'
  }

  const nested = nestedMinecraftDirSync(dir)
  const roots = nested ? [dir, nested] : [dir]
  const iconCandidates = [...roots]
  const iconKey = cfg.iconkey
  if (iconsDir && iconKey && iconKey !== 'default') {
    const keyed = safeJoin(iconsDir, iconKey.endsWith('.png') ? iconKey : `${iconKey}.png`)
    if (keyed) iconCandidates.push(keyed)
  }

  return {
    name: cfg.name || basename(dir),
    version: version || pickVersion(cfg.name, basename(dir)),
    loader,
    mods: modsCountInRoots(roots),
    icon: findIconSync(iconCandidates),
    valid: Boolean(pack) || Boolean(cfgRaw)
  }
}

function parseAtBuild(dir: string): ParsedBuild | null {
  const raw = readTextSync(join(dir, 'instance.json'))
  if (raw === null) return null
  const data = readJsonSync<AtInstanceJson>(raw)
  const versionObj = data?.version && typeof data.version === 'object' ? data.version : null
  const versionStr = typeof data?.version === 'string' ? data.version : ''
  const loaderRaw = [data?.loader, versionObj?.loader, versionObj?.type].find(Boolean)
  const loaderText = typeof loaderRaw === 'string' ? loaderRaw : JSON.stringify(loaderRaw ?? '')
  const nested = nestedMinecraftDirSync(dir)
  const roots = nested ? [dir, nested] : [dir]

  return {
    name: data?.name || basename(dir),
    version: pickVersion(
      versionObj?.version,
      versionObj?.minecraftVersion,
      versionStr,
      data?.minecraftVersion,
      data?.gameVersion,
      basename(dir)
    ),
    loader: loaderFromId(loaderText),
    mods: modsCountInRoots(roots),
    icon: findIconSync(roots),
    valid: Boolean(data)
  }
}

function parseModrinthBuild(dir: string): ParsedBuild | null {
  const indexRaw = readTextSync(join(dir, 'modrinth.index.json'))
  const profileRaw = readTextSync(join(dir, 'profile.json'))
  if (indexRaw === null && profileRaw === null) return null

  const index = readJsonSync<ModrinthIndex>(indexRaw)
  const profile = readJsonSync<ModrinthProfile>(profileRaw)
  const deps = index?.dependencies ?? {}
  const depLoader = Object.keys(deps).find((key) => /fabric|quilt|neoforge|forge/i.test(key))
  const nested = nestedMinecraftDirSync(dir)
  const roots = nested ? [dir, nested] : [dir]
  let icon = findIconSync(roots)

  if (!icon && profile?.icon) {
    const candidate = safeJoin(dir, profile.icon)
    if (candidate && isFileSync(candidate)) icon = candidate
  }

  return {
    name: profile?.name || index?.name || basename(dir),
    version: pickVersion(
      profile?.game_version,
      profile?.gameVersion,
      index?.gameVersion,
      deps.minecraft,
      index?.versionId,
      basename(dir)
    ),
    loader: loaderFromId(profile?.loader || depLoader || ''),
    mods: modsCountInRoots(roots),
    icon,
    valid: Boolean(index) || Boolean(profile)
  }
}

function parseCurseBuild(dir: string): ParsedBuild | null {
  const raw = readTextSync(join(dir, 'manifest.json'))
  if (raw === null) return null
  const manifest = readJsonSync<CfManifest>(raw)
  const modLoaders = manifest?.minecraft?.modLoaders ?? []
  const primary = modLoaders.find((l) => l.primary) ?? modLoaders[0]
  const nested = nestedMinecraftDirSync(dir)
  const roots = nested ? [dir, nested] : [dir]

  return {
    name: manifest?.name || basename(dir),
    version: pickVersion(manifest?.minecraft?.version, basename(dir)),
    loader: loaderFromId(primary?.id),
    mods: modsCountInRoots(roots),
    icon: findIconSync(roots),
    valid: Boolean(manifest)
  }
}

function customHasContent(root: string): boolean {
  const dirs = new Set(listDirsSync(root).map((name) => name.toLowerCase()))
  if (
    dirs.has('versions') || dirs.has('mods') || dirs.has('config') || dirs.has('configs') ||
    dirs.has('saves') || dirs.has('resourcepacks') || dirs.has('shaderpacks')
  ) return true
  return ['options.txt', 'version.json', 'manifest.json', 'loader.json', 'servers.dat']
    .some((name) => isFileSync(safeJoin(root, name) ?? ''))
}

function parseCustomBuild(dir: string): ParsedBuild | null {
  const nested = nestedMinecraftDirSync(dir)
  const roots = nested ? [dir, nested] : [dir]
  if (!roots.some(customHasContent)) return null

  const versionJson = readJsonSync<VersionFile>(readTextSync(join(dir, 'version.json')))
  const manifest = readJsonSync<CfManifest>(readTextSync(join(dir, 'manifest.json')))
  const loaderJson = readJsonSync<VersionFile>(readTextSync(join(dir, 'loader.json')))
  const versions = [
    ...listDirsSync(join(dir, 'versions')),
    ...(nested ? listDirsSync(join(nested, 'versions')) : [])
  ]
  const versionFolder = versions.find((v) => /^1\.\d+/.test(v))
  const loaderFolder = versions.find((v) => /fabric|quilt|forge|neoforge/i.test(v))

  return {
    name: basename(dir),
    version: pickVersion(
      versionJson?.inheritsFrom,
      versionJson?.id,
      manifest?.minecraft?.version,
      loaderJson?.inheritsFrom,
      versionFolder,
      basename(dir),
      basename(dirname(dir))
    ),
    loader: loaderFromId(
      loaderJson?.id || manifest?.minecraft?.modLoaders?.[0]?.id || loaderFolder || ''
    ),
    mods: modsCountInRoots(roots),
    icon: findIconSync(roots),
    valid: true
  }
}

function parseBuild(launcher: ExternalLauncherId, dir: string, launchersRoot?: string): ParsedBuild | null {
  switch (launcher) {
    case 'prism':
    case 'multimc':
      return parseMmcBuild(dir, launchersRoot ? join(launchersRoot, 'icons') : undefined)
    case 'atlauncher':
      return parseAtBuild(dir)
    case 'modrinth':
      return parseModrinthBuild(dir)
    case 'curseforge':
      return parseCurseBuild(dir)
    case 'custom':
      return parseCustomBuild(dir)
    default:
      return null
  }
}

function buildId(launcher: ExternalLauncherId, dir: string): string {
  const key = process.platform === 'win32' ? dir.toLowerCase() : dir
  return `${launcher}:${createHash('sha1').update(key).digest('hex').slice(0, 12)}`
}

function toExternalBuild(launcher: ExternalLauncherId, dir: string, parsed: ParsedBuild): ExternalBuild {
  return {
    id: buildId(launcher, dir),
    launcher,
    name: parsed.name || basename(dir),
    path: dir,
    version: parsed.version,
    loader: parsed.loader,
    mods: parsed.mods,
    ...(parsed.icon ? { icon: parsed.icon } : {}),
    valid: parsed.valid
  }
}

export function scanExternalBuilds(launcher: ExternalLauncherId, root: string): ExternalBuild[] {
  const base = resolve(root)
  const out: ExternalBuild[] = []
  const seen = new Set<string>()

  const add = (dir: string, parsed: ParsedBuild | null): void => {
    if (!parsed) return
    const key = process.platform === 'win32' ? dir.toLowerCase() : dir
    if (seen.has(key)) return
    seen.add(key)
    out.push(toExternalBuild(launcher, dir, parsed))
  }

  try {
    if (launcher === 'custom') {
      add(base, parseCustomBuild(base))
    }
    const names = readdirSync(base, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .slice(0, MAX_SCAN_ENTRIES)
    for (const name of names) {
      const dir = safeJoin(base, name)
      if (!dir) continue
      try {
        add(dir, parseBuild(launcher, dir, base))
      } catch {
      }
    }
  } catch {
  }

  return out
}

export function discoverLaunchers(customDir?: string): ExternalLauncher[] {
  const appData = appPath('appData', process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'))
  const documents = appPath('documents', join(homedir(), 'Documents'))
  const home = appPath('home', homedir())

  const definitions: { id: ExternalLauncherId; name: string; roots: string[] }[] = [
    { id: 'prism', name: 'Prism Launcher', roots: [join(appData, 'PrismLauncher', 'instances')] },
    { id: 'multimc', name: 'MultiMC', roots: [join(appData, 'MultiMC', 'instances')] },
    { id: 'atlauncher', name: 'ATLauncher', roots: [join(appData, 'ATLauncher', 'instances')] },
    { id: 'modrinth', name: 'Modrinth App', roots: [join(appData, 'ModrinthApp', 'profiles')] },
    {
      id: 'curseforge',
      name: 'CurseForge',
      roots: [
        join(appData, 'CurseForge', 'Minecraft', 'instances'),
        join(documents, 'CurseForge', 'Minecraft', 'instances'),
        join(documents, 'curseforge', 'minecraft', 'Instances'),
        join(home, 'Documents', 'CurseForge', 'Minecraft', 'instances')
      ]
    }
  ]

  if (customDir && customDir.trim()) {
    definitions.push({ id: 'custom', name: T('Своя папка'), roots: [resolve(customDir)] })
  }

  const result: ExternalLauncher[] = []
  for (const def of definitions) {
    const paths = dedupePaths(def.roots)
    try {
      const builds: ExternalBuild[] = []
      const seen = new Set<string>()
      let primary: string | undefined

      for (const path of paths) {
        if (!isDirSync(path)) continue
        if (!primary) primary = path
        for (const build of scanExternalBuilds(def.id, path)) {
          const key = process.platform === 'win32' ? build.path.toLowerCase() : build.path
          if (seen.has(key)) continue
          seen.add(key)
          builds.push(build)
        }
      }

      result.push({
        id: def.id,
        name: def.name,
        path: primary ?? paths[0],
        found: Boolean(primary),
        builds
      })
    } catch {
      result.push({ id: def.id, name: def.name, path: paths[0], found: false, builds: [] })
    }
  }

  return result
}

function iconForBuild(build: ExternalBuild, source: string, roots: string[]): string | undefined {
  if (build.icon && isInside(source, build.icon) && isFileSync(build.icon)) {
    return build.icon
  }
  return findIconSync(roots)
}

function validateSource(build: ExternalBuild, gameDir: string): string {
  const source = resolve(build.path)
  if (!existsSync(source) || !isDirSync(source)) {
    throw new Error(T('Внешняя сборка не найдена: {path}', { path: source }))
  }
  const root = instancesRoot(gameDir)
  if (source === root || isInside(root, source) || isInside(source, root)) {
    throw new Error(T('Внешняя сборка находится внутри папки сборок Aeterna'))
  }
  return source
}

function sourceRoots(source: string): string[] {
  const nested = nestedMinecraftDirSync(source)
  return nested ? [source, nested] : [source]
}

export async function importExternalBuild(
  build: ExternalBuild,
  mode: 'copy' | 'direct',
  gameDir: string
): Promise<{ id: string; name: string; mode: 'copy' | 'direct'; path: string; mods: number }> {
  const source = validateSource(build, gameDir)
  const roots = sourceRoots(source)
  const icon = iconForBuild(build, source, roots)
  const loader = normalizeLoader(build.loader)

  const info = await createInstance(gameDir, {
    name: build.name || basename(source),
    versionId: build.version || '',
    loader,
    mods: build.mods
  })

  if (mode === 'copy') {
    try {
      for (const root of roots) {
        for (const entry of await readdir(root, { withFileTypes: true })) {
          const key = entry.name.toLowerCase()
          if (!(entry.isDirectory() && COPY_DIRS.has(key)) && !(entry.isFile() && COPY_FILES.has(key))) continue
          await cp(join(root, entry.name), join(info.dir, entry.name), {
            recursive: true,
            filter: async file => !(await lstat(file)).isSymbolicLink()
          })
        }
      }
    } catch (error) {
      await deleteInstance(gameDir, info.id)
      throw error
    }

    let iconUrl: string | null = null
    if (icon) {
      const dest = safeJoin(info.dir, 'icon.png')
      try {
        if (dest) {
          await copyFile(icon, dest)
          iconUrl = pathToFileURL(dest).href
        }
      } catch {
      }
    }

    const mods = await countModsAsync(join(info.dir, 'mods'))
    await updateInstanceMeta(gameDir, info.id, { mods, iconUrl })
    return { id: info.id, name: info.name, mode: 'copy', path: info.dir, mods }
  }

  const mods = modsCountInRoots(roots) || build.mods
  const path = roots[roots.length - 1]
  await updateInstanceMeta(gameDir, info.id, { mods, externalPath: path, iconUrl: icon ? pathToFileURL(icon).href : null })
  return { id: info.id, name: info.name, mode: 'direct', path, mods }
}
