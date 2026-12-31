import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import AdmZip from 'adm-zip'
import { downloadFile, fetchJson, pool, readJsonSafe } from '../util/http'
import { mavenFile, type VersionJson } from './manifest'
import { detectJava } from './java'
import type { GameLayout, PlannedFile } from './paths'

import { T } from '../util/t'

const exec = promisify(execFile)
export type LoaderId = 'Fabric' | 'Forge' | 'NeoForge' | 'Quilt' | 'ForgeOptiFine' | 'FabricOptiFine' | 'Vanilla'

export interface LoaderVersion {

  version: string

  stable: boolean
}

export const LOADER_FILE = 'loader.json'

interface MetaEntry {
  loader?: { version?: string; stable?: boolean }
  version?: string
  stable?: boolean
}

const FORGE_MAVEN = 'https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml'
const NEOFORGE_MAVEN =
  'https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml'

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'user-agent': 'Aeterna/0.1' } })
  if (!res.ok) throw new Error(`HTTP ${res.status} - ${url}`)
  return res.text()
}


function versionsFromXml(xml: string, prefix: string): string[] {
  const found: string[] = []
  const re = /<version>([^<]+)<\/version>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml)) !== null) {
    const value = m[1].trim()
    if (value.startsWith(prefix)) found.push(value)
  }

  return found.reverse()
}


function neoForgePrefix(mcVersion: string): string {
  return mcVersion.startsWith('1.') ? mcVersion.slice(2) : mcVersion
}


export function normalizeLoader(loader: string | undefined | null): LoaderId {
  switch (String(loader ?? '').toLowerCase()) {
    case 'fabric':
      return 'Fabric'
    case 'fabricoptifine':
      return 'FabricOptiFine'
    case 'forge':
      return 'Forge'
    case 'forgeoptifine':
      return 'ForgeOptiFine'
    case 'neoforge':
      return 'NeoForge'
    case 'quilt':
      return 'Quilt'
    default:
      return 'Vanilla'
  }
}


function entryVersion(entry: MetaEntry): string {
  return entry.loader?.version ?? entry.version ?? ''
}

export async function loaderVersions(
  loader: LoaderId,
  mcVersion: string
): Promise<LoaderVersion[]> {
  if (loader === 'Vanilla' || !mcVersion) return []

  switch (loader) {
    case 'Fabric':
    case 'FabricOptiFine': {
      const data = await fetchJson<MetaEntry[]>(
        `https://meta.fabricmc.net/v2/versions/loader/${mcVersion}`
      )
      return (data ?? [])
        .map((entry) => ({
          version: entryVersion(entry),

          stable: (entry.loader?.stable ?? entry.stable) !== false
        }))
        .filter((v) => v.version !== '')
    }

    case 'Quilt': {
      const data = await fetchJson<MetaEntry[]>(
        `https://meta.quiltmc.org/v3/versions/loader/${mcVersion}`
      )
      return (data ?? [])
        .map((entry) => ({
          version: entryVersion(entry),
          stable: (entry.loader?.stable ?? entry.stable) !== false
        }))
        .filter((v) => v.version !== '')
    }

    case 'Forge':
    case 'ForgeOptiFine': {
      const xml = await fetchText(FORGE_MAVEN)
      return versionsFromXml(xml, `${mcVersion}-`).map((version) => ({
        version: version.slice(mcVersion.length + 1),
        stable: true
      }))
    }

    case 'NeoForge': {
      const xml = await fetchText(NEOFORGE_MAVEN)
      const prefix = `${neoForgePrefix(mcVersion)}.`
      return versionsFromXml(xml, prefix).map((version) => ({ version, stable: true }))
    }

    default:
      return []
  }
}


export interface LoaderProfile extends VersionJson {
  inheritsFrom: string
}


export function canInstallLoader(loader: LoaderId): boolean {
  return loader !== 'Vanilla'
}

function installerUrl(loader: LoaderId, mcVersion: string, loaderVersion: string): string {
  if (loader === 'Forge' || loader === 'ForgeOptiFine') {
    return `https://maven.minecraftforge.net/net/minecraftforge/forge/${mcVersion}-${loaderVersion}/forge-${mcVersion}-${loaderVersion}-installer.jar`
  }
  return `https://maven.neoforged.net/releases/net/neoforged/neoforge/${loaderVersion}/neoforge-${loaderVersion}-installer.jar`
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } })
  if (!res.ok) throw new Error(`HTTP ${res.status} - ${url}`)
  return res.text()
}

async function downloadOptiFine(
  gameDir: string,
  mcVersion: string,
  onProgress?: (file: PlannedFile, done: number, total: number) => void
): Promise<boolean> {
  const html = await fetchHtml('https://optifine.net/downloads')
  const sections = html.split(/<h2>Minecraft\s+([^<]+)<\/h2>/i)
  let fileName = ''
  for (let i = 1; i < sections.length; i += 2) {
    if (sections[i].trim() !== mcVersion) continue
    const body = sections[i + 1] ?? ''
    const mirrors = [...body.matchAll(/optifine\.net\/adloadx\?f=([^&"']+)/g)].map((m) => m[1])
    fileName = mirrors.find((f) => !f.startsWith('preview_')) ?? ''
    break
  }
  if (!fileName) return false

  const page = await fetchHtml(`https://optifine.net/adloadx?f=${encodeURIComponent(fileName)}`)
  const match = /href=["'](downloadx\?f=[^"']+)["']/.exec(page)
  if (!match) return false

  const url = `https://optifine.net/${match[1].replace(/&amp;/g, '&')}`
  const label = T('Ставим OptiFine {version}', { version: mcVersion })
  onProgress?.({ url, dest: fileName, label, category: 'library' }, 0, 1)
  const modsDir = join(gameDir, 'mods')
  await mkdir(modsDir, { recursive: true })
  await downloadFile({ url, dest: join(modsDir, fileName) })
  onProgress?.({ url, dest: fileName, label, category: 'library' }, 1, 1)
  return true
}

async function runModdedInstaller(
  layout: GameLayout,
  loader: LoaderId,
  loaderVersion: string,
  mcVersion: string,
  onProgress?: (file: PlannedFile, done: number, total: number) => void
): Promise<LoaderProfile> {
  const root = dirname(layout.versionsDir)
  await mkdir(root, { recursive: true })
  const profiles = join(root, 'launcher_profiles.json')
  try {
    await readFile(profiles)
  } catch {
    await writeFile(profiles, '{"profiles":{},"selectedProfile":"(Default)"}', 'utf8')
  }

  const tempDir = await mkdtemp(join(tmpdir(), 'aeterna-loader-'))
  const jar = join(tempDir, 'installer.jar')
  const label = T('Ставим {loader} {version}', { loader, version: loaderVersion })
  const progress = (done: number, total: number): void => {
    onProgress?.(
      { url: '', dest: jar, label, category: 'library' },
      done,
      total
    )
  }

  progress(0, 2)
  await downloadFile({ url: installerUrl(loader, mcVersion, loaderVersion), dest: jar })

  const javas = await detectJava()
  const java = javas.find((j) => j.major >= 17) ?? javas[0]
  if (!java) throw new Error(T('Java не найдена - не могу поставить {loader}', { loader }))
  progress(1, 2)

  try {
    await exec(java.path, ['-jar', jar, '--installClient', root], {
      cwd: root,
      windowsHide: true,
      maxBuffer: 32 * 1024 * 1024
    })
  } catch (error) {
    const raw = error instanceof Error ? (error as { stderr?: string }).stderr || error.message : String(error)
    throw new Error(T('Не удалось поставить {loader}: {message}', { loader, message: raw.slice(-600) }))
  }

  const zip = new AdmZip(jar)
  const profile = JSON.parse(zip.readAsText('version.json')) as LoaderProfile
  if (!profile.mainClass) throw new Error(T('{loader} отдал пустой профиль', { loader }))

  const group = loader === 'Forge' ? 'net.minecraftforge' : 'net.neoforged'
  const artifact = loader === 'Forge' ? 'forge' : 'neoforge'
  const rel = `${group.replace(/\./g, '/')}/${artifact}/${profile.id}/${artifact}-${profile.id}-client.jar`
  const host = loader === 'Forge' ? 'https://maven.minecraftforge.net' : 'https://maven.neoforged.net/releases'
  profile.libraries = [
    ...(profile.libraries ?? []),
    {
      name: `${group}:${artifact}:${profile.id}:client`,
      downloads: {
        artifact: { path: rel, url: `${host}/${rel}`, sha1: '', size: 0 }
      }
    } as NonNullable<LoaderProfile['libraries']>[number]
  ]

  await writeFile(join(layout.gameDir, LOADER_FILE), JSON.stringify(profile, null, 2), 'utf8')
  progress(2, 2)

  if (loader === 'ForgeOptiFine') {
    await downloadOptiFine(layout.gameDir, mcVersion, onProgress)
  }
  return profile
}


export async function fetchLoaderProfile(
  loader: LoaderId,
  loaderVersion: string,
  mcVersion: string
): Promise<LoaderProfile> {
  if (!loaderVersion) throw new Error(T('Не выбрана версия загрузчика'))
  if (!canInstallLoader(loader)) {
    throw new Error(T('Установка {loader} пока не поддерживается - выбери Fabric или Vanilla', { loader }))
  }

  const base =
    loader === 'Fabric' || loader === 'FabricOptiFine'
      ? 'https://meta.fabricmc.net/v2'
      : 'https://meta.quiltmc.org/v3'
  const profile = await fetchJson<LoaderProfile>(
    `${base}/versions/loader/${mcVersion}/${loaderVersion}/profile/json`
  )
  if (!profile?.mainClass) throw new Error(T('{loader} отдал пустой профиль', { loader }))
  return profile
}


export async function readLoaderProfile(dir: string): Promise<LoaderProfile | null> {
  const profile = await readJsonSafe<LoaderProfile>(join(dir, LOADER_FILE))
  if (!profile || !profile.mainClass) return null
  return profile
}


const loaderJobs = new Map<string, Promise<LoaderProfile>>()


export function installLoader(
  layout: GameLayout,
  loader: LoaderId,
  loaderVersion: string,
  mcVersion: string,
  onProgress?: (file: PlannedFile, done: number, total: number) => void
): Promise<LoaderProfile> {


  const key = `${layout.gameDir}|${loader}|${loaderVersion}|${mcVersion}`
  const running = loaderJobs.get(key)
  if (running) return running

  const job = runInstallLoader(layout, loader, loaderVersion, mcVersion, onProgress)
  loaderJobs.set(key, job)
  return job.finally(() => {
    if (loaderJobs.get(key) === job) loaderJobs.delete(key)
  })
}

async function runInstallLoader(
  layout: GameLayout,
  loader: LoaderId,
  loaderVersion: string,
  mcVersion: string,
  onProgress?: (file: PlannedFile, done: number, total: number) => void
): Promise<LoaderProfile> {
  if (loader === 'Forge' || loader === 'NeoForge' || loader === 'ForgeOptiFine') {
    return await runModdedInstaller(layout, loader, loaderVersion, mcVersion, onProgress)
  }

  const profile = await fetchLoaderProfile(loader, loaderVersion, mcVersion)

  const files: PlannedFile[] = []
  for (const lib of profile.libraries ?? []) {
    const file = mavenFile(lib)
    if (!file) continue
    files.push({
      url: file.url,
      dest: join(layout.librariesDir, file.path),
      sha1: file.sha1,
      size: file.size,
      label: file.path.split('/').pop() ?? file.path,
      category: 'library'
    })
  }

  let done = 0
  await pool(files, 6, async (file) => {
    await downloadFile({
      url: file.url,
      dest: file.dest,
      sha1: file.sha1,
      expectedSize: file.size
    })
    done++
    onProgress?.(file, done, files.length)
  })

  await writeFile(join(layout.gameDir, LOADER_FILE), JSON.stringify(profile, null, 2), 'utf8')
  return profile
}
