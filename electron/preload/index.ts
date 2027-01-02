import { contextBridge, ipcRenderer } from 'electron'
import type { UpdateEvent, UpdateState } from '../../shared/update'

export interface AppInfo {
  previewStats?: boolean
  version: string
  platform: NodeJS.Platform
  arch: string
  userData: string
  isDev: boolean

  totalMem: number

  freeMem: number

  launcherMem: number
}

export interface ProfileSkin {
  id: string
  state: string
  url: string

  variant?: string
}

export interface ProfileCape {
  id: string
  state: string
  url: string
  alias?: string
}

export interface ProfileMetadata {
  skins: ProfileSkin[]
  capes: ProfileCape[]
}

export interface PublicAccount {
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
}

export interface AppConfig {
  lastVersion: string
  discordEnabled: boolean
  autoUpdate: boolean
}

export interface DiscordStatus {
  enabled: boolean
  connected: boolean
  configured: boolean
  error: string

  masked: string
}

export interface DiscordActivity {
  name?: string
  details?: string
  state?: string
  gameVersion?: string | null
}

export interface AiBuildContext {
  versions: string[]
  builds: { name: string; version: string; loader: string; mods: string[] }[]
}

export interface AiAskPayload {
  messages: { role: 'user' | 'assistant'; content: string }[]
  mode: 'chat' | 'crash'
  context?: AiBuildContext
}

export interface AiKeyStatus {
  configured: boolean
  secureStorageAvailable: boolean
}

export type AiAskReply =
  | { ok: true; text: string }
  | {
      ok: false
      code:
        | 'missing-key'
        | 'offline'
        | 'timeout'
        | 'cooldown'
        | 'auth'
        | 'credits'
        | 'forbidden'
        | 'provider'
        | 'error'
      waitMs?: number
    }

export interface CrashReport {
  id: string
  occurredAt: string
  source: 'main' | 'renderer'
  message: string
  stack: string
  details: string
}

export type AuthErrorCode =
  | 'CLIENT_ID_MISSING'
  | 'CLIENT_ID_INVALID'
  | 'MICROSOFT_ERROR'
  | 'SESSION_MISSING'
  | 'NO_LICENSE'
  | 'BANNED'
  | 'NETWORK'
  | 'UNKNOWN'

export type AuthFailure = { ok: false; code: AuthErrorCode; message: string }

export interface InstallProgressEvent {
  phase: 'planning' | 'downloading' | 'natives' | 'loader' | 'done' | 'error' | 'cancelled'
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

export interface LiveModpack {
  id: string
  slug: string
  title: string
  author: string
  description: string
  loader: string
  gameVersions: string[]
  downloads: number
  follows: number
  mods: number | null
  iconUrl: string | null
  color: number | null
  updatedAt: string
}

export interface LiveProject {
  id: string
  slug: string
  title: string
  author: string
  description: string
  downloads: number
  follows: number
  iconUrl: string | null
  updatedAt: string

  latestVersion: string | null

  mods: number | null

  categories: string[]
}

export interface StatsReply<T> {
  ok: boolean
  data: T
  fetchedAt: number
  warning?: string
}

export interface CatalogHit {
  id: string
  slug: string
  title: string
  author: string
  description: string

  projectType: string

  loaders: string[]
  gameVersions: string[]
  downloads: number
  follows: number
  iconUrl: string
  updatedAt: string
}

export interface CatalogQuery {
  query: string

  projectType: string
  loaders: string[]
  gameVersion: string

  sort: string
  offset: number
  limit: number
}

export interface ProjectPage {
  id: string
  slug: string
  title: string
  author: string
  description: string

  body: string
  projectType: string
  loaders: string[]
  gameVersions: string[]
  downloads: number
  follows: number
  iconUrl: string
  gallery: { url: string; name: string; featured: boolean }[]
  license: string
  sourceUrl: string
  issuesUrl: string
  wikiUrl: string
  published: string
  updated: string
  clientSide: string
  serverSide: string
  latestVersion: {
    versionNumber: string
    published: string
    changelog: string
    gameVersions: string[]
    loaders: string[]
    downloads: number
  } | null
}

type LaunchResult =
  | {
      ok: true
      pid?: number
      javaPath?: string
      javaVersion?: string
      requiredJava?: number | null
      warning?: string
    }
  | AuthFailure

const api = {
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
    close: () => ipcRenderer.send('window:close'),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:is-maximized'),
    setFullscreen: (value: boolean): Promise<boolean> =>
      ipcRenderer.invoke('window:set-fullscreen', value)
  },

  app: {
    info: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),

    setLanguage: (lang: string): Promise<string> => ipcRenderer.invoke('app:set-language', lang),

    consumeCrashReport: (): Promise<CrashReport | null> =>
      ipcRenderer.invoke('app:crash-report:consume'),

    clearCrashReport: (): Promise<void> => ipcRenderer.invoke('app:crash-report:clear'),

    reportCrash: (report: Omit<CrashReport, 'id' | 'occurredAt'>): Promise<void> =>
      ipcRenderer.invoke('app:crash-report:report', report)
  },

  shell: {
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:open-external', url),

    showItem: (path: string): Promise<boolean> => ipcRenderer.invoke('shell:show-item', path)
  },

  dialog: {
    pickDirectory: (): Promise<string | null> => ipcRenderer.invoke('dialog:pick-directory')
  },

  updater: {

    subscribe: (cb: (event: UpdateEvent) => void): (() => void) => {
      const handler = (_e: unknown, event: UpdateEvent): void => cb(event)
      ipcRenderer.on('update:event', handler)
      void ipcRenderer.invoke('update:subscribe')
      return () => {
        ipcRenderer.removeListener('update:event', handler)
      }
    },

    state: (): Promise<UpdateState> => ipcRenderer.invoke('update:state'),

    check: (): Promise<void> => ipcRenderer.invoke('update:check'),

    download: (): Promise<void> => ipcRenderer.invoke('update:download'),

    install: (): Promise<void> => ipcRenderer.invoke('update:install')
  },

  config: {
    get: (): Promise<AppConfig> => ipcRenderer.invoke('config:get'),
    set: (patch: Partial<AppConfig>): Promise<AppConfig> => ipcRenderer.invoke('config:set', patch)
  },

  ai: {
    ask: (payload: AiAskPayload): Promise<AiAskReply> => ipcRenderer.invoke('ai:ask', payload),

    keyStatus: (): Promise<AiKeyStatus> => ipcRenderer.invoke('ai:key-status'),

    saveKey: (key: string): Promise<AiKeyStatus> => ipcRenderer.invoke('ai:key:save', key),

    clearKey: (): Promise<AiKeyStatus> => ipcRenderer.invoke('ai:key:clear')
  },

  discord: {
    status: (): Promise<DiscordStatus> => ipcRenderer.invoke('discord:status'),

    connect: (enabled: boolean): Promise<DiscordStatus> =>
      ipcRenderer.invoke('discord:connect', enabled),

    activity: (payload: DiscordActivity): Promise<void> =>
      ipcRenderer.invoke('discord:activity', payload)
  },

  auth: {
    clientId: (): Promise<{
      configured: boolean
      builtin: boolean
      masked: string
    }> => ipcRenderer.invoke('auth:client-id:status'),

    msmcLogin: (): Promise<
      | { ok: true; account: PublicAccount }
      | { ok: false; code: AuthErrorCode; message: string }
    > => ipcRenderer.invoke('auth:msmc:login'),

    skinUrl: (id: string): Promise<string | null> =>
      ipcRenderer.invoke('auth:accounts:skin', id),

    onMsmcProgress: (cb: (stage: string) => void): (() => void) => {
      const handler = (_e: unknown, stage: string): void => cb(stage)
      ipcRenderer.on('auth:msmc:progress', handler)
      return () => ipcRenderer.removeListener('auth:msmc:progress', handler)
    },

    listAccounts: (): Promise<{
      accounts: PublicAccount[]
      activeId: string | null
      needsRelogin: string[]
    }> => ipcRenderer.invoke('auth:accounts:list'),

    removeAccount: (id: string): Promise<{ accounts: PublicAccount[]; activeId: string | null }> =>
      ipcRenderer.invoke('auth:accounts:remove', id),

    addOffline: (
      username: string
    ): Promise<
      | { ok: true; account: PublicAccount; data: { accounts: PublicAccount[]; activeId: string | null } }
      | { ok: false; message: string }
    > => ipcRenderer.invoke('auth:accounts:offline', username),

    setActiveAccount: (
      id: string | null
    ): Promise<{ accounts: PublicAccount[]; activeId: string | null }> =>
      ipcRenderer.invoke('auth:accounts:set-active', id),

    toggleFavourite: (id: string): Promise<{ accounts: PublicAccount[]; activeId: string | null }> =>
      ipcRenderer.invoke('auth:accounts:favourite', id),

    refreshAccount: (id: string): Promise<AuthFailure | { ok: true; account: PublicAccount }> =>
      ipcRenderer.invoke('auth:accounts:refresh', id),

    refreshProfile: (id: string): Promise<AuthFailure | { ok: true; account: PublicAccount }> =>
      ipcRenderer.invoke('auth:accounts:profile', id),

    setCape: (
      id: string,
      capeId: string | null
    ): Promise<AuthFailure | { ok: true; account: PublicAccount }> =>
      ipcRenderer.invoke('auth:accounts:set-cape', id, capeId),

    setActiveSkin: (
      id: string,
      skinId: string
    ): Promise<AuthFailure | { ok: true; account: PublicAccount }> =>
      ipcRenderer.invoke('auth:accounts:set-skin', id, skinId),

    uploadSkin: (
      id: string,
      variant: 'classic' | 'slim'
    ): Promise<AuthFailure | { ok: true; account: PublicAccount }> =>
      ipcRenderer.invoke('auth:accounts:upload-skin', id, variant),

    onAccountsChanged: (cb: () => void): (() => void) => {
      const handler = (): void => cb()
      ipcRenderer.on('auth:accounts:changed', handler)
      return () => ipcRenderer.removeListener('auth:accounts:changed', handler)
    }
  },

  java: {
    detect: (): Promise<JavaInfo[]> => ipcRenderer.invoke('java:detect'),
    recommended: (
      requiredMajor: number | null,
      preferred?: string
    ): Promise<{ info: JavaInfo | null; matches: boolean; required: number | null }> =>
      ipcRenderer.invoke('java:recommended', requiredMajor, preferred)
  },

  stats: {
    modpacks: (force?: boolean): Promise<StatsReply<LiveModpack[]>> =>
      ipcRenderer.invoke('stats:modpacks', force === true),

    projects: (
      slugs: string[],
      force?: boolean
    ): Promise<StatsReply<Record<string, LiveProject>>> =>
      ipcRenderer.invoke('stats:projects', slugs, force === true),

    search: (
      query: CatalogQuery
    ): Promise<{ ok: boolean; hits: CatalogHit[]; total: number; warning?: string }> =>
      ipcRenderer.invoke('stats:search', query),

    project: (
      slug: string
    ): Promise<{ ok: boolean; page: ProjectPage | null; warning?: string }> =>
      ipcRenderer.invoke('stats:project', slug)
  },

  game: {
    defaultDir: (): Promise<string> => ipcRenderer.invoke('game:default-dir'),

    manifest: (
      gameDir: string
    ): Promise<{
      latest: { release: string; snapshot: string }
      versions: {
        id: string
        type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
        releaseTime: string
        installed: boolean
      }[]
    }> => ipcRenderer.invoke('game:manifest', gameDir),

    versionMeta: (
      gameDir: string,
      versionId: string,
      instanceId?: string
    ): Promise<{
      id: string
      type: string
      mainClass: string
      assetIndex: string
      requiredJava: number | null
      libraries: number
      installed: boolean
    }> => ipcRenderer.invoke('game:version:meta', gameDir, versionId, instanceId),

    install: (
      gameDir: string,
      versionId: string,
      instanceId?: string
    ): Promise<{ ok: true } | AuthFailure> =>
      ipcRenderer.invoke('game:install', gameDir, versionId, instanceId),

    cancelInstall: (): Promise<boolean> => ipcRenderer.invoke('game:install:cancel'),
    installing: (): Promise<boolean> => ipcRenderer.invoke('game:installing'),

    installStatus: (): Promise<{
      ok: boolean
      installing: boolean
      progress: InstallProgressEvent | null
    }> => ipcRenderer.invoke('game:install-status'),

    instances: (gameDir: string): Promise<{
      ok: boolean

      dirOk?: boolean
      instances: {
        id: string
        name: string
        versionId: string
        loader: string
        mods: number
        createdAt: number
        dir: string
        installed: boolean
        modpack?: string
        iconUrl?: string | null
      }[]
      message?: string
    }> => ipcRenderer.invoke('game:instances', gameDir),

    createInstance: (
      gameDir: string,
      meta: {
        name: string
        versionId: string
        loader: string
        loaderVersion?: string
        mods: number
        modpack?: string
        iconUrl?: string | null
      }
    ): Promise<{ ok: boolean; instance?: unknown; message?: string }> =>
      ipcRenderer.invoke('game:instance:create', gameDir, meta),

    updateInstance: (
      gameDir: string,
      id: string,
      patch: {
        name?: string
        versionId?: string
        loader?: string
        loaderVersion?: string
        memory?: number
        width?: number
        height?: number
        fullscreen?: boolean
      }
    ): Promise<{ ok: boolean; instance?: unknown; message?: string }> =>
      ipcRenderer.invoke('game:instance:update', gameDir, id, patch),

    importInstance: (
      gameDir: string,
      sourceDir: string,
      name?: string
    ): Promise<{ ok: boolean; instance?: unknown; message?: string }> =>
      ipcRenderer.invoke('game:instance:import', gameDir, sourceDir, name),

    listExternalInstances: (
      gameDir: string,
      sourceDir: string
    ): Promise<{ ok: boolean; builds?: { name: string; path: string }[]; message?: string }> =>
      ipcRenderer.invoke('game:instance:external-list', gameDir, sourceDir),

    discoverExternalLaunchers: (folder?: string): Promise<{
      ok: boolean
      launchers?: { id: string; name: string; path: string; found: boolean; builds: unknown[] }[]
      message?: string
    }> => ipcRenderer.invoke('game:instance:discover-external', folder),

    importExternalBuild: (
      gameDir: string,
      build: unknown,
      mode: 'copy' | 'direct'
    ): Promise<{ ok: boolean; instance?: unknown; message?: string }> =>
      ipcRenderer.invoke('game:instance:import-external', gameDir, build, mode),

    deleteInstance: (
      gameDir: string,
      id: string
    ): Promise<{ ok: boolean; message?: string }> =>
      ipcRenderer.invoke('game:instance:delete', gameDir, id),

    duplicateInstance: (
      gameDir: string,
      id: string
    ): Promise<{ ok: boolean; instance?: unknown; message?: string }> =>
      ipcRenderer.invoke('game:instance:duplicate', gameDir, id),

    exportInstance: (
      gameDir: string,
      id: string
    ): Promise<{ ok: boolean; path?: string; canceled?: boolean; message?: string }> =>
      ipcRenderer.invoke('game:instance:export', gameDir, id),

    installModpack: (
      gameDir: string,
      slug: string,
      iconUrl?: string | null
    ): Promise<{ ok: boolean; instance?: unknown; message?: string }> =>
      ipcRenderer.invoke('game:modpack:install', gameDir, slug, iconUrl ?? undefined),

    installProjectFile: (
      gameDir: string,
      instanceId: string,
      slug: string,
      projectType: string
    ): Promise<{ ok: boolean; file?: string; message?: string; already?: boolean }> =>
      ipcRenderer.invoke('game:project:install', gameDir, instanceId, slug, projectType),

    installedProjects: (
      gameDir: string,
      instanceId: string
    ): Promise<{ ok: boolean; projectIds: string[]; slugs: string[]; message?: string }> =>
      ipcRenderer.invoke('game:project:installed', gameDir, instanceId),

    instanceFolders: (
      gameDir: string,
      id: string
    ): Promise<{
      ok: boolean
      folders?: {
        key: string
        label: string
        path: string
        exists: boolean
        files: number
        size: number
      }[]
      message?: string
    }> => ipcRenderer.invoke('game:instance:folders', gameDir, id),

    instanceStats: (
      gameDir: string,
      id: string
    ): Promise<{
      ok: boolean
      stats?: {
        mods: number
        resourcePacks: number
        shaderPacks: number
        saves: number
        screenshots: number
        size: number
        lastModified: number
      }
      meta?: {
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
      javaRequired?: number | null
      javaVersion?: string | null
      javaInstalled?: boolean
      message?: string
    }> => ipcRenderer.invoke('game:instance:stats', gameDir, id),

    instanceFiles: (
      gameDir: string,
      id: string,
      kind: 'mods' | 'resourcepacks' | 'shaderpacks' | 'saves' | 'screenshots'
    ): Promise<{
      ok: boolean
      files?: {
        name: string
        size: number
        modified: number
        enabled: boolean
        isDirectory: boolean
      }[]
      message?: string
    }> => ipcRenderer.invoke('game:instance:files', gameDir, id, kind),

    setModEnabled: (gameDir: string, id: string, name: string, enabled: boolean): Promise<{ ok: boolean; message?: string }> =>
      ipcRenderer.invoke('game:instance:mod-enabled', gameDir, id, name, enabled),

    deleteInstanceFile: (
      gameDir: string,
      id: string,
      kind: 'mods' | 'resourcepacks' | 'shaderpacks' | 'saves' | 'screenshots',
      name: string
    ): Promise<{ ok: boolean; message?: string }> =>
      ipcRenderer.invoke('game:instance:delete-file', gameDir, id, kind, name),

    importInstanceFiles: (
      gameDir: string,
      id: string,
      kind: 'mods' | 'resourcepacks' | 'shaderpacks' | 'saves' | 'screenshots',
      items: { name: string; path?: string; data?: Uint8Array }[]
    ): Promise<{
      ok: boolean
      imported: number
      skipped: number
      names: string[]
      message?: string
    }> => ipcRenderer.invoke('game:instance:import-files', gameDir, id, kind, items),

    openInstanceFolder: (
      gameDir: string,
      id: string,
      key?: string
    ): Promise<{ ok: boolean; message?: string }> =>
      ipcRenderer.invoke('game:instance:open', gameDir, id, key),

    repairInstance: (
      gameDir: string,
      id: string
    ): Promise<{ ok: boolean; message?: string }> =>
      ipcRenderer.invoke('game:instance:repair', gameDir, id),

    cleanLegacy: (
      gameDir: string
    ): Promise<{ ok: boolean; removed?: string[]; bytes?: number; message?: string }> =>
      ipcRenderer.invoke('game:storage:clean', gameDir),

    onModpackProgress: (
      cb: (p: { file: string; done: number; total: number }) => void
    ): (() => void) => {
      const listener = (_e: unknown, p: { file: string; done: number; total: number }): void =>
        cb(p)
      ipcRenderer.on('game:modpack-progress', listener)
      return () => ipcRenderer.removeListener('game:modpack-progress', listener)
    },

    loaderVersions: (
      loader: 'Fabric' | 'Forge' | 'NeoForge' | 'Quilt' | 'ForgeOptiFine' | 'FabricOptiFine' | 'Vanilla',
      mcVersion: string
    ): Promise<{
      ok: boolean
      versions: { version: string; stable: boolean }[]
      updatedAt: number
      message?: string
    }> => ipcRenderer.invoke('game:loader-versions', loader, mcVersion),

    launch: (options: Record<string, unknown>): Promise<LaunchResult> =>
      ipcRenderer.invoke('game:launch', options),

    stop: (): Promise<boolean> => ipcRenderer.invoke('game:stop'),
    playtime: (): Promise<import('../../shared/playtime').PlaytimeData & {preview?: import('../../shared/playtime').PlaytimeData}> => ipcRenderer.invoke('game:playtime'),
    running: (): Promise<boolean> => ipcRenderer.invoke('game:running'),

    onInstallProgress: (cb: (p: InstallProgressEvent) => void): (() => void) => {
      const handler = (_e: unknown, payload: InstallProgressEvent): void => cb(payload)
      ipcRenderer.on('game:install-progress', handler)
      return () => ipcRenderer.removeListener('game:install-progress', handler)
    },
    onLog: (
      cb: (line: { level: 'INFO' | 'WARN' | 'ERROR'; text: string }) => void
    ): (() => void) => {
      const handler = (
        _e: unknown,
        payload: { level: 'INFO' | 'WARN' | 'ERROR'; text: string }
      ): void => cb(payload)
      ipcRenderer.on('game:log', handler)
      return () => ipcRenderer.removeListener('game:log', handler)
    },
    onExit: (cb: (payload: { code: number | null }) => void): (() => void) => {
      const handler = (_e: unknown, payload: { code: number | null }): void => cb(payload)
      ipcRenderer.on('game:exit', handler)
      return () => ipcRenderer.removeListener('game:exit', handler)
    }
  },

  platform: process.platform
}

export type AeternaApi = typeof api

contextBridge.exposeInMainWorld('aeterna', api)
