import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
import { downloadFile, fetchJson, pool } from '../util/http'
import { safeJoin } from '../util/safe-path'
import { createInstance, updateInstanceMeta, type InstanceInfo } from './instances'
import { loaderVersions, normalizeLoader } from './loaders'

import { T } from '../util/t'
const MODRINTH = 'https://api.modrinth.com/v2'

interface ModrinthFile {
  path: string
  hashes: { sha1: string; sha512: string }
  env?: { client?: string; server?: string } | null

  url?: string
  downloads?: string[]
  fileSize: number
}

function fileUrl(file: ModrinthFile): string | null {
  return file.url ?? file.downloads?.[0] ?? null
}

interface ModrinthVersion {
  id: string
  name: string
  version_number: string
  game_versions: string[]
  loaders: string[]
  files: ModrinthFile[]
  dependencies?: { project_id: string; file_name: string; dependency_type: string }[]
}

interface MrpackIndex {
  formatVersion: number
  game: string
  versionId: string
  name: string
  files: { path: string; hashes: { sha1: string }; downloads: string[]; env?: { client?: string; server?: string } }[]
  overrides: string[]

  dependencies?: Record<string, string>
}

export async function installModpack(
  gameDir: string,
  slug: string,
  onProgress?: (info: { file: string; done: number; total: number }) => void,
  iconUrl?: string | null
): Promise<InstanceInfo> {
  const versions = await fetchJson<ModrinthVersion[]>(`${MODRINTH}/project/${slug}/version`)
  const version = versions?.[0]
  if (!version) throw new Error(T('У сборки нет ни одной версии'))

  const primary = version.files.find((f) => f.path.endsWith('.mrpack')) ?? version.files[0]
  if (!primary) throw new Error(T('У сборки нет файлов для скачивания'))

  const mcVersion = version.game_versions[0] ?? ''
  const loader = normalizeLoader(version.loaders[0])


  let loaderVersion = ''
  if (loader !== 'Vanilla' && mcVersion) {
    try {
      const list = await loaderVersions(loader, mcVersion)
      loaderVersion = (list.find((v) => v.stable) ?? list[0])?.version ?? ''
    } catch {
    }
  }


  const instance = await createInstance(gameDir, {
    name: version.name || slug,
    versionId: mcVersion,
    loader,
    loaderVersion,
    mods: 0,
    modpack: slug,
    iconUrl: iconUrl ?? null
  })



  const archivePath = safeJoin(join(instance.dir, 'downloads'), primary.path)
  if (!archivePath) throw new Error(T('У сборки некорректное имя файла для скачивания'))
  const primaryUrl = fileUrl(primary)
  if (!primaryUrl) throw new Error(T('У сборки нет файла для скачивания'))
  await mkdir(join(instance.dir, 'downloads'), { recursive: true })
  await downloadFile({
    url: primaryUrl,
    dest: archivePath,
    sha1: primary.hashes.sha1
  })

  const zip = new AdmZip(archivePath)
  const entries = zip.getEntries()




  const MAX_ZIP_ENTRIES = 10_000
  const MAX_UNCOMPRESSED = 2 * 1024 * 1024 * 1024
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(T('Слишком много файлов в архиве сборки'))
  }
  let uncompressed = 0
  for (const entry of entries) {
    uncompressed += entry.header?.size ?? 0
    if (uncompressed > MAX_UNCOMPRESSED) {
      throw new Error(T('Архив сборки слишком большой после распаковки'))
    }
  }


  const indexEntry = entries.find((e) => e.entryName === 'modrinth.index.json')
  let index: MrpackIndex | null = null
  if (indexEntry) {
    const indexBytes = indexEntry.getData()
    if (indexBytes.length > 16 * 1024 * 1024) {
      throw new Error(T('Файл описания сборки слишком большой'))
    }
    index = JSON.parse(indexBytes.toString('utf8')) as MrpackIndex
    await writeFile(join(instance.dir, 'modrinth.index.json'), JSON.stringify(index, null, 2), 'utf8')
  }


  const loaderKey: Record<string, string> = {
    Fabric: 'fabric-loader',
    Quilt: 'quilt-loader',
    Forge: 'forge',
    NeoForge: 'neoforge'
  }
  const requiredLoader = index?.dependencies?.[loaderKey[loader] ?? '']
  if (requiredLoader && requiredLoader !== loaderVersion) {
    loaderVersion = requiredLoader
    await updateInstanceMeta(gameDir, instance.id, { loaderVersion })
    instance.loaderVersion = requiredLoader
  }


  for (const entry of entries) {
    if (entry.isDirectory) continue
    if (entry.entryName === 'modrinth.index.json') continue

    const prefix = entry.entryName.startsWith('overrides/')
      ? 'overrides/'
      : entry.entryName.startsWith('client-overrides/') ? 'client-overrides/' : null
    if (!prefix) continue


    const dest = safeJoin(instance.dir, entry.entryName.slice(prefix.length))
    if (!dest) continue
    await extractTo(entry, dest)
  }


  const files = index?.files ?? []
  let done = 0
  await pool(files, 4, async (file) => {

    if (file.env?.client === 'unsupported') return
    const url = file.downloads?.[0]
    const dest = safeJoin(instance.dir, file.path)
    if (!url || !dest) throw new Error(T('Не удалось загрузить файл сборки: {file}', { file: file.path }))
    await downloadFile({
      url,
      dest,
      sha1: file.hashes.sha1
    })
    done++
    onProgress?.({ file: file.path, done, total: files.length })
  })


  const modCount = files.filter((f) => f.path.startsWith('mods/')).length
  if (modCount > 0) await updateInstanceMeta(gameDir, instance.id, { mods: modCount })

  return { ...instance, mods: modCount, installed: false }
}


async function extractTo(entry: AdmZip.IZipEntry, dest: string): Promise<void> {
  const { mkdir } = await import('node:fs/promises')
  const { dirname } = await import('node:path')
  await mkdir(dirname(dest), { recursive: true })
  await writeFile(dest, entry.getData())
}
