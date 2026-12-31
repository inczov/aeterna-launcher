import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fetchJson, readJsonSafe } from '../util/http'
import { safeSegment } from '../util/safe-path'

import { T } from '../util/t'
const MANIFEST_URL = 'https://launchermeta.mojang.com/mc/game/version_manifest_v2.json'
const VERSION_URL = 'https://launchermeta.mojang.com/mc/game'

export interface ManifestVersion {
  id: string
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
  url: string
  time: string
  releaseTime: string
}

export interface VersionManifest {
  latest: { release: string; snapshot: string }
  versions: ManifestVersion[]
}

export interface Rule {
  action: 'allow' | 'disallow'
  os?: { name?: string; version?: string; arch?: string }
  features?: Record<string, boolean>
}

export interface ArgumentObject {
  rules?: Rule[]
  value: string | string[]
}

export type Argument = string | ArgumentObject

export interface Library {
  name: string
  rules?: Rule[]
  natives?: Record<string, string>
  extract?: { exclude?: string[] }
  downloads?: {
    artifact?: { path: string; url: string; sha1?: string; size?: number }
    classifiers?: Record<
      string,
      { path: string; url: string; sha1?: string; size?: number }
    >
  }

  url?: string
  sha1?: string
  size?: number
}

export interface VersionJson {
  id: string
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
  mainClass: string
  minecraftArguments?: string
  arguments?: { game: Argument[]; jvm: Argument[] }
  libraries: Library[]
  assetIndex: { id: string; sha1?: string; size?: number; totalSize?: number; url: string }
  assets: string
  downloads: {
    client: { path?: string; url: string; sha1?: string; size?: number }
    server?: { path: string; url: string; sha1?: string; size?: number }
  }
  logging?: {
    client?: {
      argument: string
      file: { id: string; sha1?: string; size?: number; url: string }
      type: 'log4j-xml'
    }
  }
  javaVersion?: { component: string; majorVersion: number }
  minecraftDirectory?: string
  releaseTime?: string

  inheritsFrom?: string
}

export async function getManifest(gameDir: string): Promise<VersionManifest> {
  const cacheDir = join(gameDir, 'aeterna')
  await mkdir(cacheDir, { recursive: true })
  const cachePath = join(cacheDir, 'manifest.json')

  const cached = await readJsonSafe<{
    fetchedAt: number
    manifest: VersionManifest
  }>(cachePath)
  if (cached && Date.now() - cached.fetchedAt < 6 * 60 * 60 * 1000) {
    return cached.manifest
  }

  try {
    const manifest = await fetchJson<VersionManifest>(MANIFEST_URL)
    await writeFile(cachePath, JSON.stringify({ fetchedAt: Date.now(), manifest }), 'utf8')
    return manifest
  } catch (err) {

    if (cached) return cached.manifest
    throw err
  }
}

export async function getVersionJson(
  gameDir: string,
  versionId: string
): Promise<{ json: VersionJson; url: string }> {

  const id = safeSegment(versionId, '')
  if (!id) throw new Error(T('Некорректный идентификатор версии'))

  const local = join(resolve(gameDir || '.'), 'versions', id, `${id}.json`)
  const saved = await readJsonSafe<VersionJson>(local)
  if (saved?.id) return { json: saved, url: '' }

  const manifest = await getManifest(gameDir)
  const entry = manifest.versions.find((v) => v.id === versionId)
  if (entry) return { json: await fetchJson<VersionJson>(entry.url), url: entry.url }


  const url = `${VERSION_URL}/${encodeURIComponent(id)}/${encodeURIComponent(id)}.json`
  return { json: await fetchJson<VersionJson>(url), url }
}


export function mavenFile(lib: Library): {
  path: string
  url: string
  sha1?: string
  size?: number
} | null {
  if (lib.downloads?.artifact) return lib.downloads.artifact
  if (!lib.url || !lib.name) return null

  const parts = lib.name.split(':')
  if (parts.length < 3) return null
  const [group, artifact, version, classifier] = parts
  const rel = [
    group.replace(/\./g, '/'),
    artifact,
    version,
    `${artifact}-${version}${classifier ? `-${classifier}` : ''}.jar`
  ].join('/')

  return {
    path: rel,
    url: `${lib.url.replace(/\/+$/, '')}/${rel}`,
    sha1: lib.sha1,
    size: lib.size
  }
}


export function mergeVersionJson(parent: VersionJson, child: VersionJson): VersionJson {
  return {
    ...parent,
    ...child,
    id: parent.id,
    assetIndex: parent.assetIndex,
    assets: parent.assets,
    downloads: parent.downloads,
    minecraftArguments: parent.minecraftArguments,
    logging: child.logging ?? parent.logging,
    javaVersion: child.javaVersion ?? parent.javaVersion,
    libraries: [...(parent.libraries ?? []), ...(child.libraries ?? [])],
    arguments: {
      game: [...(parent.arguments?.game ?? []), ...(child.arguments?.game ?? [])],
      jvm: [...(parent.arguments?.jvm ?? []), ...(child.arguments?.jvm ?? [])]
    }
  }
}


export function rulesAllow(
  rules: Rule[] | undefined,
  features: Record<string, boolean> = {}
): boolean {
  if (!rules || rules.length === 0) return true

  let allowed = false
  for (const rule of rules) {
    if (!matchesOs(rule.os) || !matchesFeatures(rule.features, features)) continue
    allowed = rule.action === 'allow'
  }
  return allowed
}

function matchesOs(os: Rule['os']): boolean {
  if (!os?.name) return true
  const names = os.name.split('|')
  const current =
    process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux'
  return names.includes(current)
}

function matchesFeatures(
  features: Rule['features'],
  values: Record<string, boolean>
): boolean {
  if (!features) return true
  return Object.entries(features).every(([key, expected]) => (values[key] ?? false) === expected)
}


export function resolveArguments(
  args: Argument[] | undefined,
  replacements: Record<string, string>
): string[] {
  if (!args) return []

  const result: string[] = []
  for (const arg of args) {

    if (typeof arg === 'string') {
      result.push(substitute(arg, replacements))
      continue
    }

    if (!rulesAllow(arg.rules)) continue

    const values = typeof arg.value === 'string' ? [arg.value] : arg.value
    for (const value of values) result.push(substitute(value, replacements))
  }
  return result
}

export function substitute(value: string, replacements: Record<string, string>): string {
  let out = value
  for (const [key, replacement] of Object.entries(replacements)) {
    if (out.includes(key)) out = out.split(key).join(replacement)
  }
  return out
}