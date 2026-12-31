import { dirname, join, resolve } from 'node:path'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import AdmZip from 'adm-zip'
import { fetchJson, sha1File } from '../util/http'
import { safeJoin, safeSegment } from '../util/safe-path'
import { rulesAllow, mavenFile, type Library, type VersionJson } from './manifest'

export interface PlannedFile {
  url: string
  dest: string
  sha1?: string
  size?: number
  label: string
  category: 'client' | 'library' | 'asset' | 'log4j'
}

export interface GameLayout {
  gameDir: string
  assetsDir: string
  librariesDir: string
  versionsDir: string
  nativesDir: string
  versionDir: string
}

export function defaultGameDir(): string {
  const appData = process.env.APPDATA ?? join(process.env.HOME ?? '.', '.config')
  return join(appData, '.minecraft', 'aeterna')
}

export function layoutFor(gameDir: string, versionId: string, dataDir?: string): GameLayout {

  const safe = gameDir?.trim()
  const gameDirAbs = resolve(safe && safe !== '' ? safe : defaultGameDir())
  const safeData = dataDir?.trim()
  const root = safeData && safeData !== '' ? resolve(safeData) : gameDirAbs

  const version = safeSegment(versionId, 'unknown')
  return {
    gameDir: gameDirAbs,
    assetsDir: join(root, 'assets'),
    librariesDir: join(root, 'libraries'),
    versionsDir: join(root, 'versions'),
    nativesDir: join(root, 'natives', version),
    versionDir: join(root, 'versions', version)
  }
}

function nativeClassifier(library: Library): string | undefined {
  const natives = library.natives
  if (!natives) return undefined
  if (process.platform === 'win32') return natives.windows
  if (process.platform === 'darwin') return natives.macos ?? natives.osx
  return natives.linux
}

export interface LibraryPlan {

  artifact?: { path: string; url: string; sha1?: string; size?: number }

  natives?: { path: string; url: string; sha1?: string; size?: number }
  exclude?: string[]
}

export function planLibraries(versionJson: VersionJson): LibraryPlan[] {
  const plans: LibraryPlan[] = []

  for (const lib of versionJson.libraries ?? []) {
    if (!rulesAllow(lib.rules)) continue

    const plan: LibraryPlan = {}
    const artifact = mavenFile(lib)
    if (artifact) plan.artifact = artifact

    const classifier = nativeClassifier(lib)
    if (classifier && lib.downloads?.classifiers?.[classifier]) {
      plan.natives = lib.downloads.classifiers[classifier]
      plan.exclude = lib.extract?.exclude
    }

    if (plan.artifact || plan.natives) plans.push(plan)
  }

  return plans
}

export interface AssetIndexJson {
  objects: Record<string, { hash: string; size?: number }>
}

export interface InstallPlan {
  files: PlannedFile[]

  nativeJars: { path: string; url: string; sha1?: string; exclude?: string[] }[]
  assetIndex: AssetIndexJson
  assetIndexId: string
  totalBytes: number
}

export function clientJarName(versionJson: VersionJson): string {
  return versionJson.downloads.client.path ?? `${versionJson.id}.jar`
}


export async function planInstall(
  layout: GameLayout,
  versionJson: VersionJson
): Promise<InstallPlan> {
  const files: PlannedFile[] = []
  const nativeJars: InstallPlan['nativeJars'] = []


  files.push({
    url: versionJson.downloads.client.url,
    dest: join(layout.versionDir, clientJarName(versionJson)),
    sha1: versionJson.downloads.client.sha1,
    size: versionJson.downloads.client.size,
    label: clientJarName(versionJson),
    category: 'client'
  })


  const log4j = versionJson.logging?.client
  if (log4j?.file) {
    files.push({
      url: log4j.file.url,
      dest: join(layout.versionDir, log4j.file.id),
      sha1: log4j.file.sha1,
      size: log4j.file.size,
      label: log4j.file.id,
      category: 'log4j'
    })
  }


  for (const plan of planLibraries(versionJson)) {
    if (plan.artifact) {
      files.push({
        url: plan.artifact.url,
        dest: join(layout.librariesDir, plan.artifact.path),
        sha1: plan.artifact.sha1,
        size: plan.artifact.size,
        label: plan.artifact.path.split('/').pop() ?? plan.artifact.path,
        category: 'library'
      })
    }
    if (plan.natives) {
      files.push({
        url: plan.natives.url,
        dest: join(layout.librariesDir, plan.natives.path),
        sha1: plan.natives.sha1,
        size: plan.natives.size,
        label: plan.natives.path.split('/').pop() ?? plan.natives.path,
        category: 'library'
      })
      nativeJars.push({
        path: join(layout.librariesDir, plan.natives.path),
        url: plan.natives.url,
        sha1: plan.natives.sha1,
        exclude: plan.exclude
      })
    }
  }


  const assetIndexId = versionJson.assetIndex.id
  const assetIndexUrl = versionJson.assetIndex.url
  const assetIndex = await fetchJson<AssetIndexJson>(assetIndexUrl)

  files.push({
    url: assetIndexUrl,
    dest: join(layout.assetsDir, 'indexes', `${assetIndexId}.json`),
    size: versionJson.assetIndex.size,
    label: `index/${assetIndexId}.json`,
    category: 'asset'
  })

  for (const [name, entry] of Object.entries(assetIndex.objects)) {
    files.push({
      url: `https://resources.download.minecraft.net/${entry.hash.slice(0, 2)}/${entry.hash}`,
      dest: join(layout.assetsDir, 'objects', entry.hash.slice(0, 2), entry.hash),
      sha1: entry.hash,
      size: entry.size,
      label: name,
      category: 'asset'
    })
  }

  const totalBytes = files.reduce((sum, f) => sum + (f.size ?? 0), 0)

  return { files, nativeJars, assetIndex, assetIndexId, totalBytes }
}

const NATIVES_MARKER = '.aeterna-natives.json'

interface NativesMarker {
  jars: { path: string; size: number; mtime: number }[]
  excludes: string[]
  count: number
}

async function nativesFingerprint(
  jars: { path: string; exclude?: string[] }[]
): Promise<NativesMarker> {
  const out: NativesMarker = { jars: [], excludes: [], count: 0 }
  for (const jar of jars) {
    try {
      const info = await stat(jar.path)
      out.jars.push({ path: jar.path, size: info.size, mtime: Math.round(info.mtimeMs) })
    } catch {

    }
    for (const name of jar.exclude ?? []) {
      if (!out.excludes.includes(name)) out.excludes.push(name)
    }
  }
  out.excludes.sort()
  return out
}

export async function extractNatives(
  layout: GameLayout,
  jars: { path: string; exclude?: string[] }[]
): Promise<number> {
  await mkdir(layout.nativesDir, { recursive: true })

  const markerPath = join(layout.nativesDir, NATIVES_MARKER)
  const fingerprint = await nativesFingerprint(jars)

  try {
    const previous = JSON.parse(await readFile(markerPath, 'utf8')) as NativesMarker
    if (
      previous.count !== undefined &&
      JSON.stringify(previous.jars) === JSON.stringify(fingerprint.jars) &&
      JSON.stringify(previous.excludes) === JSON.stringify(fingerprint.excludes)
    ) {

      return 0
    }
  } catch {

  }

  let extracted = 0

  for (const jar of jars) {
    try {
      await stat(jar.path)
      const zip = new AdmZip(jar.path)
      const excluded = new Set(jar.exclude ?? [])

      for (const entry of zip.getEntries()) {
        if (entry.isDirectory) continue
        const name = entry.entryName

        if (name.startsWith('META-INF/') || excluded.has(name)) continue

        const dest = safeJoin(layout.nativesDir, name)
        if (!dest) continue

        await mkdir(dirname(dest), { recursive: true })
        await writeFile(dest, entry.getData())
        extracted++
      }
    } catch {

    }
  }

  await writeFile(
    markerPath,
    JSON.stringify({ ...fingerprint, count: extracted }, null, 2),
    'utf8'
  ).catch(() => {

  })

  return extracted
}

export async function isVersionInstalled(
  layout: GameLayout,
  versionJson: VersionJson
): Promise<boolean> {
  const jar = join(layout.versionDir, clientJarName(versionJson))
  try {
    await stat(jar)
  } catch {
    return false
  }

  const indexFile = join(layout.assetsDir, 'indexes', `${versionJson.assetIndex.id}.json`)
  try {
    const index = JSON.parse(await readFile(indexFile, 'utf8')) as AssetIndexJson
    const sample = Object.values(index.objects).slice(0, 25)
    for (const entry of sample) {
      await stat(join(layout.assetsDir, 'objects', entry.hash.slice(0, 2), entry.hash))
    }
    return true
  } catch {
    return false
  }
}


export const verifyFile = async (path: string, sha1?: string): Promise<boolean> => {
  if (!sha1) return true
  try {
    return (await sha1File(path)) === sha1
  } catch {
    return false
  }
}