import type { Dirent } from 'node:fs'
import { readdir, rm, lstat, stat, rename, access } from 'node:fs/promises'
import { join, relative, isAbsolute, basename } from 'node:path'

import { T } from '../util/t'
export type BuildFileKind = 'mods' | 'resourcepacks' | 'shaderpacks' | 'saves' | 'screenshots'

export interface BuildFile {
  name: string

  size: number

  modified: number

  enabled: boolean

  isDirectory: boolean
}

export interface BuildStats {
  mods: number
  resourcePacks: number
  shaderPacks: number
  saves: number
  screenshots: number

  size: number

  lastModified: number
}

const SERVICE_DIRS = new Set(['versions', 'libraries', 'assets', 'natives'])

async function countFiles(dir: string, match: (name: string) => boolean): Promise<number> {
  try {
    const entries = await readdir(dir)
    return entries.filter(match).length
  } catch {
    return 0
  }
}

async function countDirs(dir: string): Promise<number> {
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    return entries.filter((e) => e.isDirectory()).length
  } catch {
    return 0
  }
}

async function scanSize(dir: string): Promise<{ size: number; lastModified: number }> {
  let size = 0
  let lastModified = 0
  const stack: string[] = [dir]

  while (stack.length) {
    const current = stack.pop() as string
    let entries: Dirent[]
    try {
      entries = await readdir(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) {

        if (current === dir && SERVICE_DIRS.has(entry.name.toLowerCase())) continue
        stack.push(full)
        continue
      }
      try {
        const info = await stat(full)
        size += info.size
        if (info.mtimeMs > lastModified) lastModified = info.mtimeMs
      } catch {

      }
    }
  }

  return { size, lastModified }
}

export async function getBuildStats(dir: string): Promise<BuildStats> {
  const [mods, resourcePacks, shaderPacks, saves, screenshots, walk] = await Promise.all([
    countFiles(join(dir, 'mods'), (f) => f.endsWith('.jar') || f.endsWith('.jar.disabled')),
    countFiles(join(dir, 'resourcepacks'), (f) => f.endsWith('.zip')),
    countFiles(join(dir, 'shaderpacks'), (f) => f.endsWith('.zip')),
    countDirs(join(dir, 'saves')),
    countFiles(join(dir, 'screenshots'), (f) => /\.(png|jpg|jpeg)$/i.test(f)),
    scanSize(dir)
  ])

  return {
    mods,
    resourcePacks,
    shaderPacks,
    saves,
    screenshots,
    size: walk.size,
    lastModified: walk.lastModified
  }
}

export async function listBuildFiles(dir: string, kind: BuildFileKind): Promise<BuildFile[]> {
  const path = join(dir, kind)
  let entries: Dirent[] = []
  try {
    entries = await readdir(path, { withFileTypes: true })
  } catch {
    return []
  }

  const out: BuildFile[] = []
  for (const entry of entries) {
    const full = join(path, entry.name)
    let size = 0
    let modified = 0
    try {
      const info = await stat(full)
      size = info.size
      modified = info.mtimeMs
    } catch {
      continue
    }    out.push({
      name: entry.name,
      size,
      modified,
      enabled: !entry.name.endsWith('.disabled'),
      isDirectory: entry.isDirectory()
    })
  }

  return out.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

export async function setModEnabled(dir: string, name: string, enabled: boolean): Promise<void> {
  if (!name || basename(name) !== name || name.includes('\\') || name === '.' || name === '..') {
    throw new Error(T('Некорректное имя файла'))
  }
  const source = join(dir, 'mods', name)
  const targetName = enabled ? name.replace(/\.disabled$/, '') : name.replace(/(?:\.disabled)?$/, '.disabled')
  if (targetName === name) return
  const target = join(dir, 'mods', targetName)
  try {
    await access(target)
    throw new Error(T('Файл с таким именем уже существует'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  await rename(source, target)
}

export async function deleteBuildFile(
  dir: string,
  kind: string,
  name: string
): Promise<void> {
  const kinds: BuildFileKind[] = ['mods', 'resourcepacks', 'shaderpacks', 'saves', 'screenshots']
  if (!kinds.includes(kind as BuildFileKind)) throw new Error(T('Неизвестная папка сборки'))

  const clean = String(name ?? '')
  if (
    !clean ||
    clean === '.' ||
    clean === '..' ||
    clean.includes('/') ||
    clean.includes('\\') ||
    clean.includes('\0') ||
    isAbsolute(clean)
  ) {
    throw new Error(T('Некорректное имя файла'))
  }

  const folder = join(dir, kind)
  const target = join(folder, clean)
  const rel = relative(folder, target)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(T('Файл вне папки сборки'))
  }

  let info
  try {
    info = await lstat(target)
  } catch {
    throw new Error(T('Файл уже удалён'))
  }

  if (info.isSymbolicLink()) throw new Error(T('Нельзя удалять ссылки'))

  await rm(target, { recursive: info.isDirectory(), force: false })
}

const FOLDER_KEYS = [
  'mods',
  'config',
  'saves',
  'screenshots',
  'resourcepacks',
  'shaderpacks',
  'data',
  'schematics'
] as const

export type BuildFolderKey = (typeof FOLDER_KEYS)[number]

export function buildFolderPath(dir: string, key: string): string | null {
  if (!key || key === 'root') return dir
  if (!(FOLDER_KEYS as readonly string[]).includes(key)) return null
  return join(dir, key)
}

export const FOLDER_LABEL: Record<string, string> = {
  get mods() { return T('Моды') },
  get config() { return T('Конфиги') },
  get saves() { return T('Миры') },
  get screenshots() { return T('Скриншоты') },
  get resourcepacks() { return T('Ресурспаки') },
  get shaderpacks() { return T('Шейдеры') },
  get data() { return T('Датапаки') },
  get schematics() { return T('Схемы') }
}

export function buildFolderName(dir: string, gameDir: string): string {
  const rel = relative(gameDir, dir)
  return rel ? rel : dir
}
