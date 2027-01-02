import type { ProfileMetadata } from '../electron/preload/index'

export type PageId =
  | 'home'
  | 'builds'
  | 'stats'
  | 'build'
  | 'mods'
  | 'accounts'
  | 'knowledge'
  | 'updates'
  | 'ai'
  | 'settings'
  | 'play'

export type LoaderType = 'Fabric' | 'Forge' | 'NeoForge' | 'Quilt' | 'ForgeOptiFine' | 'FabricOptiFine' | 'Vanilla'

export interface Instance {

  id: string

  name: string

  versionId: string

  loader: LoaderType

  loaderVersion?: string

  mods: number

  createdAt: number

  dir: string

  installed: boolean

  modpack?: string

  iconUrl?: string | null

  iconBg?: string | null

  iconSymbol?: string | null

  legacy?: boolean

  lastLaunch?: number

  memory?: number

  width?: number

  height?: number

  fullscreen?: boolean
}

export type BuildFileKind = 'mods' | 'resourcepacks' | 'shaderpacks' | 'saves' | 'screenshots'

export interface BuildFile {
  name: string
  size: number
  modified: number

  enabled: boolean
  isDirectory: boolean
}

export interface BuildStatsView {
  stats: {
    mods: number
    resourcePacks: number
    shaderPacks: number
    saves: number
    screenshots: number
    size: number
    lastModified: number
  }
  meta: {
    name?: string
    versionId?: string
    loader?: string
    loaderVersion?: string
    modpack?: string
    iconUrl?: string | null
    createdAt?: number
    lastLaunch?: number
    memory?: number
    width?: number
    height?: number
    fullscreen?: boolean
  }
  javaRequired: number | null
  javaVersion: string | null
  javaInstalled: boolean
}

export interface LocalBuild {
  id: string
  name: string

  mcVersion: string

  loader: LoaderType

  loaderVersion: string

  installed: boolean

  modpack?: string
  accent: [string, string]
  iconSeed: number
}

export interface Account {
  id: string
  username: string
  uuid: string

  offline: boolean

  mcTokenExpires: number
  addedAt: number
  lastUsedAt: number
  favourite: boolean
  skinUrl?: string

  profileMetadata?: ProfileMetadata

  profileFetchedAt?: number

  needsRelogin?: boolean

  hue: number
}

export interface Build {
  id: string
  name: string
  author: string
  loader: LoaderType
  mcVersion: string

  mods: number | null

  downloads: number | null

  follows: number | null
  updatedAt: string
  description: string
  tags: string[]
  accent: [string, string]
  iconSeed: number

  iconUrl?: string | null

  iconBg?: string | null

  iconSymbol?: string | null

  slug?: string
  installed: boolean
  favourite: boolean

  live: boolean

  baseName?: string

  original?: string
}

export type NewsType = 'release' | 'feature' | 'fix' | 'note'

export interface NewsItem {

  id: number
  title: string

  date: string

  description: string

  excerpt?: string
  type: NewsType

  tag?: string

  read?: boolean
}

export interface ModEntry {
  id: string
  name: string
  version: string
  loader: LoaderType
  description: string
  enabled: boolean
  stage: 'installed' | 'available'

  slug?: string

  downloads?: number | null

  follows?: number | null
}

export interface Toast {
  id: string
  title: string
  description?: string
  tone: 'info' | 'success' | 'error' | 'warn'
}

export interface McVersion {
  id: string
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
  releaseTime: string
  installed: boolean
}

export interface VersionMeta {
  id: string
  type: string
  mainClass: string
  assetIndex: string
  requiredJava: number | null
  libraries: number
  installed: boolean
}

export type InstallPhase =
  | 'planning'
  | 'downloading'
  | 'natives'

  | 'loader'
  | 'done'
  | 'error'
  | 'cancelled'

export interface InstallProgress {
  phase: InstallPhase
  progress: number
  downloadedBytes: number
  totalBytes: number
  file: string

  label?: string
  category: string
  filesDone: number
  filesTotal: number
  speedBytesPerSecond: number
  versionId: string
  error?: string
}

export interface JavaInfo {
  path: string
  version: string
  major: number
  source: string
}

export type GamePhase =
  | 'idle'
  | 'starting'
  | 'running'
  | 'stopping'
  | 'stopped'
  | 'error'

export interface LaunchState {
  phase: GamePhase
  progress: number
  task: string
  versionId?: string
}

export interface LogLine {
  time: string
  level: 'INFO' | 'WARN' | 'ERROR' | 'DEBUG'
  text: string
}
