import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { downloadFile, fetchJson, fetchJsonPost, sha1File } from '../util/http'
import { safeJoin } from '../util/safe-path'
import { instanceDir, readInstanceMeta, updateInstanceMeta } from './instances'

import { T } from '../util/t'
const MODRINTH = 'https://api.modrinth.com/v2'

const TARGET_DIR: Record<string, string> = {
  mod: 'mods',
  resourcepack: 'resourcepacks',
  shader: 'shaderpacks',
  datapack: 'datapacks'
}

interface ModrinthFile {
  filename: string
  primary?: boolean
  hashes: { sha1?: string; sha512?: string }

  url?: string

  downloads?: string[]
  size?: number
}

function fileUrl(file: ModrinthFile): string | null {
  return file.url ?? file.downloads?.[0] ?? null
}

interface ModrinthVersion {
  id: string
  project_id?: string
  version_number: string
  version_type?: string
  game_versions: string[]
  loaders: string[]
  files: ModrinthFile[]
}

export interface InstallFileResult {
  ok: boolean
  message?: string

  file?: string


  already?: boolean
}


export interface InstalledProjects {
  projectIds: string[]
  slugs: string[]
}




const MANIFEST_FILE = 'aeterna-projects.json'

interface ManifestItem {
  projectId: string
  slug?: string
  type: string
  file: string
  size?: number
}

interface Manifest {
  version: 1
  items: ManifestItem[]
}

async function readManifest(instancePath: string): Promise<Manifest> {
  try {
    const parsed = JSON.parse(await readFile(join(instancePath, MANIFEST_FILE), 'utf8')) as Partial<Manifest>
    const items = Array.isArray(parsed.items)
      ? parsed.items.filter(
          (i): i is ManifestItem =>
            !!i && typeof i.projectId === 'string' && typeof i.type === 'string' && typeof i.file === 'string'
        )
      : []
    return { version: 1, items }
  } catch {
    return { version: 1, items: [] }
  }
}

async function writeManifest(instancePath: string, manifest: Manifest): Promise<void> {
  const target = join(instancePath, MANIFEST_FILE)
  const tmp = `${target}.tmp`
  await writeFile(tmp, JSON.stringify(manifest, null, 2), 'utf8')
  await rename(tmp, target)
}


const locks = new Map<string, Promise<unknown>>()

function withLock<T>(key: string, job: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve()
  const run = prev.then(job, job)
  const tail = run.catch(() => undefined)
  locks.set(key, tail)
  void tail.then(() => {
    if (locks.get(key) === tail) locks.delete(key)
  })
  return run
}


const unknownFiles = new Set<string>()

const MAX_HASHED_FILES = 600

interface PresentFile {
  type: string
  file: string
  path: string
  size: number
  mtime: number
}

async function listPresentFiles(instancePath: string): Promise<PresentFile[]> {
  const out: PresentFile[] = []
  for (const [type, folder] of Object.entries(TARGET_DIR)) {
    const dir = join(instancePath, folder)
    let names: string[] = []
    try {
      names = await readdir(dir)
    } catch {
      continue
    }
    for (const file of names) {
      if (!/\.(jar|zip)$/i.test(file)) continue
      try {
        const path = join(dir, file)
        const info = await stat(path)
        if (info.isFile()) out.push({ type, file, path, size: info.size, mtime: info.mtimeMs })
      } catch {
      }
    }
  }
  return out
}


async function scanInstance(instancePath: string): Promise<ManifestItem[]> {
  const manifest = await readManifest(instancePath)
  const present = await listPresentFiles(instancePath)
  const byKey = new Map(present.map((f) => [`${f.type}/${f.file}`, f]))


  const kept = manifest.items.filter((item) => {
    const file = byKey.get(`${item.type}/${item.file}`)
    return !!file && (item.size === undefined || item.size === file.size)
  })
  let changed = kept.length !== manifest.items.length

  const knownKeys = new Set(kept.map((i) => `${i.type}/${i.file}`))
  const unknown = present
    .filter((f) => !knownKeys.has(`${f.type}/${f.file}`))
    .filter((f) => !unknownFiles.has(`${f.path}|${f.size}|${f.mtime}`))
    .slice(0, MAX_HASHED_FILES)

  if (unknown.length > 0) {
    try {
      const hashed: { f: PresentFile; sha1: string }[] = []
      for (let i = 0; i < unknown.length; i += 8) {
        const batch = unknown.slice(i, i + 8)
        const sums = await Promise.all(batch.map((f) => sha1File(f.path).catch(() => '')))
        batch.forEach((f, n) => {
          if (sums[n]) hashed.push({ f, sha1: sums[n] })
        })
      }

      if (hashed.length > 0) {
        const found = await fetchJsonPost<Record<string, { project_id?: string }>>(
          `${MODRINTH}/version_files`,
          { hashes: hashed.map((h) => h.sha1), algorithm: 'sha1' }
        )
        for (const { f, sha1 } of hashed) {
          const projectId = found?.[sha1]?.project_id
          if (projectId) {
            kept.push({ projectId, type: f.type, file: f.file, size: f.size })
            changed = true
          } else {
            unknownFiles.add(`${f.path}|${f.size}|${f.mtime}`)
          }
        }
      }
    } catch {
    }
  }

  if (changed) await writeManifest(instancePath, { version: 1, items: kept }).catch(() => undefined)
  return kept
}


export async function listInstalledProjects(
  gameDir: string,
  instanceId: string
): Promise<InstalledProjects> {
  const instancePath = instanceDir(gameDir, instanceId)
  const items = await withLock(instancePath, () => scanInstance(instancePath))
  return {
    projectIds: [...new Set(items.map((i) => i.projectId))],
    slugs: [...new Set(items.map((i) => i.slug).filter((s): s is string => !!s))]
  }
}

async function recordInstalled(instancePath: string, item: ManifestItem): Promise<void> {
  await withLock(instancePath, async () => {
    const manifest = await readManifest(instancePath)
    const items = manifest.items.filter((i) => !(i.type === item.type && i.file === item.file))
    items.push(item)
    await writeManifest(instancePath, { version: 1, items })
  })
}

function loaderSlug(loader: string): string {
  return (loader ?? '').trim().toLowerCase()
}

function pickVersion(
  versions: ModrinthVersion[],
  gameVersion: string,
  loader: string
): ModrinthVersion | null {
  const withFiles = versions.filter((v) => (v.files ?? []).some((f) => fileUrl(f) !== null))
  const loaderWanted = loaderSlug(loader)
  const loaderMatches = (v: ModrinthVersion): boolean =>
    !loaderWanted ||
    loaderWanted === 'vanilla' ||
    !(v.loaders ?? []).length ||
    (v.loaders ?? []).some((l) => loaderSlug(l) === loaderWanted)
  const versionMatches = (v: ModrinthVersion): boolean =>
    !gameVersion || (v.game_versions ?? []).includes(gameVersion)

  return withFiles.find((v) => loaderMatches(v) && versionMatches(v)) ?? null
}

function pickFile(files: ModrinthFile[]): ModrinthFile | null {
  return files.find((f) => f.primary) ?? files.find((f) => f.filename.endsWith('.jar')) ?? files[0] ?? null
}

export async function installProjectFile(
  gameDir: string,
  instanceId: string,
  slug: string,
  projectType: string
): Promise<InstallFileResult> {
  const dir = TARGET_DIR[projectType]
  if (!dir) return { ok: false, message: T('Неизвестный тип проекта: {projectType}', { projectType }) }

  const instancePath = instanceDir(gameDir, instanceId)
  const meta = await readInstanceMeta(instancePath)
  if (!meta) return { ok: false, message: T('Сборка не найдена') }

  const versions = await fetchJson<ModrinthVersion[]>(`${MODRINTH}/project/${slug}/version`)
  const all = versions ?? []
  const candidates = [
    pickVersion(all, meta.versionId, meta.loader),
    pickVersion(all, meta.versionId, '')
  ].filter((v): v is ModrinthVersion => v !== null)

  const unique = candidates.filter((v, i) => candidates.findIndex((x) => x.id === v.id) === i)

  if (unique.length === 0) {
    return {
      ok: false,
      message: T('Нет версии «{slug}» для Minecraft {version}. Файл не скачан.', {
        slug,
        version: meta.versionId
      })
    }
  }


  const projectId = all.find((v) => v.project_id)?.project_id ?? slug
  const present = (await withLock(instancePath, () => scanInstance(instancePath))).find(
    (i) => i.projectId === projectId && i.type === projectType
  )
  if (present) return { ok: true, already: true, file: present.file }


  const problems: string[] = []
  for (const version of unique) {
    const file = pickFile(version.files ?? [])
    const url = file ? fileUrl(file) : null
    if (!file || !url) {
      problems.push(T('У версии нет файла для скачивания'))
      continue
    }

    try {

      const dest = safeJoin(join(instancePath, dir), file.filename)
      if (!dest) return { ok: false, message: T('Некорректное имя файла: {filename}', { filename: file.filename }) }

      await mkdir(join(instancePath, dir), { recursive: true })
      const existedBefore = await stat(dest).then(() => true, () => false)
      await downloadFile({
        url,
        dest,
        sha1: file.hashes?.sha1
      })

      const size = await stat(dest).then((i) => i.size, () => undefined)
      await recordInstalled(instancePath, {
        projectId: version.project_id ?? projectId,
        slug,
        type: projectType,
        file: file.filename,
        size
      })


      if (!existedBefore && projectType === 'mod' && typeof meta.mods === 'number') {
        await updateInstanceMeta(gameDir, instanceId, { mods: meta.mods + 1 })
      }

      return { ok: true, file: file.filename }
    } catch (err) {
      problems.push(err instanceof Error ? err.message : String(err))
    }
  }

  return { ok: false, message: problems[0] ?? T('Не удалось скачать файл проекта') }
}
