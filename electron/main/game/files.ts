import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { T } from '../util/t'
export interface FolderInfo {

  key: string

  label: string

  path: string

  exists: boolean

  files: number

  size: number
}

const FOLDERS: { key: string; label: string; dir: string }[] = [
  { key: 'mods', get label() { return T('Моды') }, dir: 'mods' },
  { key: 'config', get label() { return T('Конфиги') }, dir: 'config' },
  { key: 'saves', get label() { return T('Миры') }, dir: 'saves' },
  { key: 'screenshots', get label() { return T('Скриншоты') }, dir: 'screenshots' },
  { key: 'resourcepacks', get label() { return T('Ресурспаки') }, dir: 'resourcepacks' },
  { key: 'shaderpacks', get label() { return T('Шейдеры') }, dir: 'shaderpacks' },
  { key: 'data', get label() { return T('Датапаки') }, dir: 'data' },
  { key: 'schematics', get label() { return T('Схемы') }, dir: 'schematics' }
]

async function countFiles(path: string): Promise<{ files: number; size: number }> {
  let files = 0
  let size = 0
  let entries: string[]
  try {
    entries = await readdir(path)
  } catch {
    return { files: 0, size: 0 }
  }
  for (const name of entries) {
    try {
      const info = await stat(join(path, name))
      if (info.isDirectory()) {
        const nested = await countFiles(join(path, name))
        files += nested.files
        size += nested.size
      } else {
        files++
        size += info.size
      }
    } catch {

    }
  }
  return { files, size }
}

export async function listInstanceFolders(instanceDir: string): Promise<FolderInfo[]> {
  const out: FolderInfo[] = []
  for (const folder of FOLDERS) {
    const path = join(instanceDir, folder.dir)
    let exists = false
    try {
      const info = await stat(path)
      exists = info.isDirectory()
    } catch {
      exists = false
    }
    const { files, size } = exists ? await countFiles(path) : { files: 0, size: 0 }
    out.push({ key: folder.key, label: folder.label, path, exists, files, size })
  }
  return out
}
