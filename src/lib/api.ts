import type {
  Account,
  BuildFile,
  BuildFileKind,
  BuildStatsView,
  InstallProgress,
  Instance,
  JavaInfo,
  LoaderType,
  LogLine,
  McVersion,
  VersionMeta
} from '@/types'
import type { AuthErrorCode, AuthFailure, PublicAccount } from '../../electron/preload/index'
import type { AiAskPayload, AiAskReply, AiKeyStatus, CrashReport, CatalogHit, CatalogQuery, DiscordActivity, DiscordStatus, LiveModpack, LiveProject, ProjectPage, StatsReply } from '../../electron/preload/index'
import type { AppInfo } from '../../electron/preload/index'
import type { UpdateEvent, UpdateState } from '../../shared/update'

import { T, locale } from '@/lib/t'
const bridge = window.aeterna

export const isDesktop = Boolean(bridge)

async function ipc<T>(path: string, fallback: T, args: unknown[] = [], ms = 12000): Promise<T> {
  if (!bridge) return fallback
  let timer = 0
  try {
    const fn = path
      .split('.')
      .reduce<unknown>(
        (acc, key) => (acc as Record<string, unknown> | undefined)?.[key],
        bridge
      )
    if (typeof fn !== 'function') throw new Error(T('{path}: канал не найден', { path }))

    let call: Promise<T>
    try {
      call = (fn as (...a: unknown[]) => Promise<T>)(...args)
    } catch (err) {

      call = Promise.reject(err)
    }

    const timeout = new Promise<T>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error(T('{path}: нет ответа', { path }))), ms)
    })
    return await Promise.race([call, timeout])
  } catch (err) {
    console.warn(T('[Aeterna] IPC {path} не ответил:', { path }), err)
    return fallback
  } finally {
    window.clearTimeout(timer)
  }
}

const hueOf = (id: string): number => {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 360
  return hash
}

const toAccount = (raw: PublicAccount, needsRelogin: boolean): Account => ({
  ...raw,
  needsRelogin,
  hue: hueOf(raw.id)
})


export type ProfileResult =
  | { ok: true; account: Account }
  | { ok: false; code?: AuthErrorCode; message: string }

const profileResult = (
  res: AuthFailure | { ok: true; account: PublicAccount }
): ProfileResult =>
  res.ok
    ? { ok: true, account: toAccount(res.account, false) }
    : { ok: false, code: res.code, message: res.message }



const DEMO_ACCOUNTS: Account[] = [
  {
    id: 'demo-1',
    username: 'DanyaPlay',
    uuid: '8f2a1c64-6b9e-4d3a-9c11-7f0a2b3d4e5f',
    offline: false,
    mcTokenExpires: Date.now() + 86400000,
    addedAt: Date.now() - 1000 * 60 * 60 * 24 * 42,
    lastUsedAt: Date.now() - 1000 * 60 * 14,
    favourite: true,


    hue: 258
  }
]

const DEMO_VERSIONS: McVersion[] = [
  { id: '1.21.11', type: 'release', releaseTime: '2026-09-01T12:00:00+00:00', installed: false },
  { id: '1.21.8', type: 'release', releaseTime: '2026-07-15T12:00:00+00:00', installed: false },
  { id: '1.20.1', type: 'release', releaseTime: '2023-06-12T12:00:00+00:00', installed: false },
  { id: '1.8.9', type: 'release', releaseTime: '2015-12-10T12:00:00+00:00', installed: false }
]


const DEMO_INSTANCES: Instance[] = [
  {
    id: '1.21.11',
    name: T('Основа 1.21.11'),
    versionId: '1.21.11',
    loader: 'Fabric',
    loaderVersion: '0.19.5',
    mods: 57,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 6,
    dir: 'C:\\Users\\player\\AppData\\Roaming\\.minecraft\\aeterna\\instances\\1.21.11',
    installed: true,
    iconUrl: null
  },
  {
    id: '1.20.1',
    name: T('Ваниль 1.20.1'),
    versionId: '1.20.1',
    loader: 'Vanilla',
    mods: 0,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 40,
    dir: 'C:\\Users\\player\\AppData\\Roaming\\.minecraft\\aeterna\\instances\\1.20.1',
    installed: false,
    iconUrl: null
  }
]

const DEMO_STATS: BuildStatsView = {
  stats: {
    mods: 57,
    resourcePacks: 9,
    shaderPacks: 2,
    saves: 15,
    screenshots: 325,
    size: 1_638_000_000,
    lastModified: Date.now() - 1000 * 60 * 60 * 19
  },
  meta: { lastLaunch: Date.now() - 1000 * 60 * 60 * 4, modpack: undefined },
  javaRequired: 21,
  javaVersion: '21.0.4 (Eclipse Adoptium)',
  javaInstalled: true
}

const DEMO_FILES: Record<string, BuildFile[]> = {
  mods: [
    { name: 'sodium-0.6.13+mc1.21.11.jar', size: 1_240_000, modified: Date.now() - 8.64e7, enabled: true, isDirectory: false },
    { name: 'iris-1.9.1+1.21.11.jar', size: 4_120_000, modified: Date.now() - 8.64e7, enabled: true, isDirectory: false },
    { name: 'lithium-0.14.8.jar', size: 860_000, modified: Date.now() - 1.7e8, enabled: true, isDirectory: false },
    { name: 'old-shaders-bridge.jar.disabled', size: 120_000, modified: Date.now() - 2.6e8, enabled: false, isDirectory: false }
  ],
  resourcepacks: [
    { name: 'Faithful_32x-1.21.zip', size: 12_800_000, modified: Date.now() - 3e8, enabled: true, isDirectory: false }
  ],
  shaderpacks: [
    { name: 'ComplementaryReimagined_r5.3.zip', size: 96_400_000, modified: Date.now() - 3e8, enabled: true, isDirectory: false }
  ],
  saves: [
    { name: T('Дом у озера'), size: 240_000_000, modified: Date.now() - 4e7, enabled: true, isDirectory: true },
    { name: T('Тестовый мир'), size: 18_000_000, modified: Date.now() - 6e8, enabled: true, isDirectory: true }
  ],
  screenshots: [
    { name: '2026-10-14_21.33.11.png', size: 2_400_000, modified: Date.now() - 8e7, enabled: true, isDirectory: false },
    { name: '2026-10-15_19.02.44.png', size: 3_100_000, modified: Date.now() - 7e7, enabled: true, isDirectory: false }
  ]
}




export const statsApi = {
  async modpacks(force = false): Promise<StatsReply<LiveModpack[]>> {
    return ipc<StatsReply<LiveModpack[]>>(
      'stats.modpacks',
      { ok: false, data: [], fetchedAt: 0, warning: T('Главный процесс недоступен') },
      [force],
      20000
    )
  },

  async projects(
    slugs: string[],
    force = false
  ): Promise<StatsReply<Record<string, LiveProject>>> {
    return ipc<StatsReply<Record<string, LiveProject>>>(
      'stats.projects',
      { ok: false, data: {}, fetchedAt: 0, warning: T('Главный процесс недоступен') },
      [slugs, force],
      20000
    )
  },


  async search(
    query: CatalogQuery
  ): Promise<{ ok: boolean; hits: CatalogHit[]; total: number; warning?: string }> {
    return ipc<{ ok: boolean; hits: CatalogHit[]; total: number; warning?: string }>(
      'stats.search',
      { ok: false, hits: [], total: 0, warning: T('Главный процесс недоступен') },
      [query],
      20000
    )
  },


  async project(
    slug: string
  ): Promise<{ ok: boolean; page: ProjectPage | null; warning?: string }> {
    return ipc<{ ok: boolean; page: ProjectPage | null; warning?: string }>(
      'stats.project',
      { ok: false, page: null, warning: T('Главный процесс недоступен') },
      [slug],
      20000
    )
  }
}


export const configApi = {
  async get(): Promise<{
    lastVersion: string
    discordEnabled: boolean
    autoUpdate: boolean
  }> {
    return ipc('config.get', { lastVersion: '', discordEnabled: true, autoUpdate: true })
  },

  async set(patch: { lastVersion?: string; discordEnabled?: boolean; autoUpdate?: boolean }): Promise<void> {
    await ipc<unknown>('config.set', null, [patch], 5000)
  }
}




export const discordApi = {
  async status(): Promise<DiscordStatus> {
    return ipc<DiscordStatus>('discord.status', {
      enabled: false,
      connected: false,
      configured: false,
      error: T('Главный процесс недоступен'),
      masked: ''
    })
  },


  async connect(enabled: boolean): Promise<DiscordStatus> {
    return ipc<DiscordStatus>(
      'discord.connect',
      {
        enabled: false,
        connected: false,
        configured: false,
        error: T('Главный процесс недоступен'),
        masked: ''
      },
      [enabled],
      15000
    )
  },

  async activity(payload: DiscordActivity): Promise<void> {
    await ipc<unknown>('discord.activity', null, [payload], 5000)
  }
}

export const aiApi = {
  async ask(payload: AiAskPayload): Promise<AiAskReply> {
    return ipc<AiAskReply>('ai.ask', { ok: false, code: 'error' }, [payload], 60000)
  },
  keyStatus: (): Promise<AiKeyStatus> =>
    ipc<AiKeyStatus>('ai.keyStatus', { configured: false, secureStorageAvailable: false }, [], 5000),
  saveKey: (key: string): Promise<AiKeyStatus> =>
    Promise.resolve(bridge?.ai.saveKey(key) ?? Promise.reject(new Error(T('ИИ доступен только в приложении лаунчера')))),
  clearKey: (): Promise<AiKeyStatus> =>
    Promise.resolve(bridge?.ai.clearKey() ?? { configured: false, secureStorageAvailable: false })
}



export interface AccountsSnapshot {
  accounts: Account[]
  activeId: string | null
}

export const accountsApi = {
  async list(): Promise<AccountsSnapshot> {
    const fallback: AccountsSnapshot = { accounts: DEMO_ACCOUNTS, activeId: DEMO_ACCOUNTS[0].id }
    if (!bridge) return fallback
    const data = await ipc<{
      accounts: PublicAccount[]
      activeId: string | null
      needsRelogin: string[]
    }>('auth.listAccounts', {
      accounts: [],
      activeId: null,
      needsRelogin: []
    })
    return {
      accounts: (data.accounts ?? []).map((a) => toAccount(a, data.needsRelogin?.includes(a.id))),
      activeId: data.activeId ?? null
    }
  },

  async remove(id: string): Promise<AccountsSnapshot> {
    if (!bridge) return { accounts: [], activeId: null }
    const data = await bridge.auth.removeAccount(id)
    return { accounts: data.accounts.map((a) => toAccount(a, false)), activeId: data.activeId }
  },


  async addOffline(
    username: string
  ): Promise<
    | { ok: true; account: Account }
    | { ok: false; message: string }
  > {
    if (!bridge) {
      return { ok: false, message: T('Добавление аккаунтов работает только в приложении Aeterna') }
    }
    const res = await bridge.auth.addOffline(username)
    if (!res.ok) return { ok: false, message: res.message }
    return { ok: true, account: toAccount(res.account, false) }
  },

  async setActive(id: string | null): Promise<AccountsSnapshot> {
    if (!bridge) return { accounts: DEMO_ACCOUNTS, activeId: id }
    const data = await bridge.auth.setActiveAccount(id)
    return { accounts: data.accounts.map((a) => toAccount(a, false)), activeId: data.activeId }
  },

  async toggleFavourite(id: string): Promise<void> {
    await bridge?.auth.toggleFavourite(id)
  },

  async refresh(
    id: string
  ): Promise<{ ok: boolean; message?: string; code?: AuthErrorCode }> {
    if (!bridge) return { ok: true }
    const res = await bridge.auth.refreshAccount(id)
    if (res.ok) return { ok: true }
    return { ok: false, message: res.message, code: res.code }
  },




  async refreshProfile(id: string): Promise<ProfileResult> {
    if (!bridge) return { ok: false, message: T('Профиль есть только в приложении Aeterna') }
    return profileResult(await bridge.auth.refreshProfile(id))
  },


  async setCape(id: string, capeId: string | null): Promise<ProfileResult> {
    if (!bridge) return { ok: false, message: T('Плащи есть только в приложении Aeterna') }
    return profileResult(await bridge.auth.setCape(id, capeId))
  },


  async setActiveSkin(id: string, skinId: string): Promise<ProfileResult> {
    if (!bridge) return { ok: false, message: T('Скины есть только в приложении Aeterna') }
    return profileResult(await bridge.auth.setActiveSkin(id, skinId))
  },


  async uploadSkin(id: string, variant: 'classic' | 'slim'): Promise<ProfileResult> {
    if (!bridge) return { ok: false, message: T('Загрузка скина - только в приложении Aeterna') }
    return profileResult(await bridge.auth.uploadSkin(id, variant))
  },


  onAccountsChanged(cb: () => void): () => void {
    return bridge ? bridge.auth.onAccountsChanged(cb) : () => {}
  },




  async msmcLogin(): Promise<
    { ok: true; account: Account } | { ok: false; code: AuthErrorCode; message: string }
  > {
    if (!bridge) {
      return {
        ok: false,
        code: 'UNKNOWN',
        message: T('Вход доступен только в приложении Aeterna')
      }
    }
    const res = await bridge.auth.msmcLogin()
    if (!res.ok) return res
    return { ok: true, account: toAccount(res.account, false) }
  },


  async skinUrl(id: string): Promise<string | null> {
    if (!bridge) return null
    return (await bridge.auth.skinUrl(id)) ?? null
  },


  onMsmcProgress(cb: (stage: string) => void): () => void {
    if (!bridge) return () => {}
    return bridge.auth.onMsmcProgress(cb)
  },
}



export const javaApi = {
  async detect(): Promise<JavaInfo[]> {
    if (!bridge) return []
    return bridge.java.detect()
  },

  async recommended(
    requiredMajor: number | null,
    preferred?: string
  ): Promise<{ info: JavaInfo | null; matches: boolean; required: number | null }> {
    if (!bridge) return { info: null, matches: true, required: requiredMajor }
    return bridge.java.recommended(requiredMajor, preferred)
  }
}



export const gameApi = {
  async playtime() {
    if (!bridge) throw Error('Требуется приложение')
    return bridge.game.playtime()
  },
  async defaultDir(): Promise<string | null> {
    if (!bridge) return null
    return bridge.game.defaultDir()
  },

  async manifest(
    gameDir: string
  ): Promise<{ latest: { release: string; snapshot: string }; versions: McVersion[] }> {
    if (!bridge) return { latest: { release: '1.21.11', snapshot: '26w10a' }, versions: DEMO_VERSIONS }
    return bridge.game.manifest(gameDir)
  },

  async versionMeta(gameDir: string, versionId: string, instanceId?: string): Promise<VersionMeta> {
    if (!bridge) {
      const minor = Number(versionId.split('.')[1] ?? 21)
      return {
        id: versionId,
        type: 'release',
        mainClass: 'net.minecraft.client.main.Main',
        assetIndex: versionId,
        requiredJava: minor >= 20 ? 21 : 8,
        libraries: 30,
        installed: false
      }
    }
    return bridge.game.versionMeta(gameDir, versionId, instanceId)
  },

  async install(
    gameDir: string,
    versionId: string,
    instanceId?: string
  ): Promise<{ ok: boolean; message?: string; code?: string }> {
    if (!bridge) {
      await new Promise((r) => setTimeout(r, 1200))
      return { ok: true }
    }
    return bridge.game.install(gameDir, versionId, instanceId)
  },


  async instances(gameDir: string): Promise<{ instances: Instance[]; dirOk: boolean | null }> {
    if (!bridge) return { instances: DEMO_INSTANCES, dirOk: true }
    const reply = await bridge.game.instances(gameDir)
    return reply.ok
      ? { instances: reply.instances as Instance[], dirOk: reply.dirOk ?? null }
      : { instances: [], dirOk: null }
  },

  async createInstance(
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
  ): Promise<{ ok: boolean; instance?: Instance; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    const reply = await bridge.game.createInstance(gameDir, meta)
    return { ok: reply.ok, instance: reply.instance as Instance | undefined, message: reply.message }
  },


  async updateInstance(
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
  ): Promise<{ ok: boolean; instance?: Instance; message?: string }> {
    if (!bridge) {

      const demo = DEMO_INSTANCES.find((i) => i.id === id)
      if (!demo) return { ok: false, message: T('Сборка не найдена') }
      Object.assign(demo, patch)
      return { ok: true, instance: { ...demo } }
    }
    const reply = await bridge.game.updateInstance(gameDir, id, patch)
    return { ok: reply.ok, instance: reply.instance as Instance | undefined, message: reply.message }
  },


  async importInstance(
    gameDir: string,
    sourceDir: string,
    name?: string
  ): Promise<{ ok: boolean; instance?: Instance; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    const reply = await bridge.game.importInstance(gameDir, sourceDir, name)
    return { ok: reply.ok, instance: reply.instance as Instance | undefined, message: reply.message }
  },

  async listExternalInstances(
    gameDir: string,
    sourceDir: string
  ): Promise<{ ok: boolean; builds?: { name: string; path: string }[]; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    return bridge.game.listExternalInstances(gameDir, sourceDir)
  },

  async discoverExternalLaunchers(folder?: string): Promise<{
    ok: boolean
    launchers?: { id: string; name: string; path: string; found: boolean; builds: unknown[] }[]
    message?: string
  }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    return bridge.game.discoverExternalLaunchers(folder)
  },

  async importExternalBuild(
    gameDir: string,
    build: unknown,
    mode: 'copy' | 'direct'
  ): Promise<{ ok: boolean; instance?: Instance; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    const reply = await bridge.game.importExternalBuild(gameDir, build, mode)
    return { ok: reply.ok, instance: reply.instance as Instance | undefined, message: reply.message }
  },

  async deleteInstance(
    gameDir: string,
    id: string
  ): Promise<{ ok: boolean; message?: string }> {
    if (!bridge) return { ok: false }
    return bridge.game.deleteInstance(gameDir, id)
  },


  async duplicateInstance(
    gameDir: string,
    id: string
  ): Promise<{ ok: boolean; instance?: Instance; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    const reply = await bridge.game.duplicateInstance(gameDir, id)
    return { ok: reply.ok, instance: reply.instance as Instance | undefined, message: reply.message }
  },


  async exportInstance(
    gameDir: string,
    id: string
  ): Promise<{ ok: boolean; path?: string; canceled?: boolean; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    return bridge.game.exportInstance(gameDir, id)
  },


  async installModpack(
    gameDir: string,
    slug: string,
    iconUrl?: string | null
  ): Promise<{ ok: boolean; instance?: Instance; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    const reply = await bridge.game.installModpack(gameDir, slug, iconUrl)
    return { ok: reply.ok, instance: reply.instance as Instance | undefined, message: reply.message }
  },

  onModpackProgress: (
    cb: (p: { file: string; done: number; total: number }) => void
  ): (() => void) => bridge?.game.onModpackProgress(cb) ?? (() => {}),


  async installProjectFile(
    gameDir: string,
    instanceId: string,
    slug: string,
    projectType: string
  ): Promise<{ ok: boolean; file?: string; message?: string; already?: boolean }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    return bridge.game.installProjectFile(gameDir, instanceId, slug, projectType)
  },


  async installedProjects(
    gameDir: string,
    instanceId: string
  ): Promise<{ projectIds: string[]; slugs: string[] }> {
    if (!bridge) return { projectIds: [], slugs: [] }
    const reply = await bridge.game.installedProjects(gameDir, instanceId)
    return { projectIds: reply.projectIds ?? [], slugs: reply.slugs ?? [] }
  },


  async instanceFolders(
    gameDir: string,
    id: string
  ): Promise<{ key: string; label: string; path: string; exists: boolean; files: number; size: number }[]> {
    if (!bridge) return []
    const reply = await bridge.game.instanceFolders(gameDir, id)
    return reply.folders ?? []
  },


  async instanceStats(gameDir: string, id: string): Promise<BuildStatsView | null> {
    if (!bridge) return DEMO_STATS
    const reply = await bridge.game.instanceStats(gameDir, id)
    if (!reply.ok || !reply.stats) return null
    return {
      stats: reply.stats,
      meta: reply.meta ?? {},
      javaRequired: reply.javaRequired ?? null,
      javaVersion: reply.javaVersion ?? null,
      javaInstalled: Boolean(reply.javaInstalled)
    }
  },


  async instanceFiles(gameDir: string, id: string, kind: BuildFileKind): Promise<BuildFile[]> {
    if (!bridge) return DEMO_FILES[kind] ?? []
    const reply = await bridge.game.instanceFiles(gameDir, id, kind)
    return reply.files ?? []
  },


  async setModEnabled(gameDir: string, id: string, name: string, enabled: boolean): Promise<{ ok: boolean; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    return bridge.game.setModEnabled(gameDir, id, name, enabled)
  },

  async deleteInstanceFile(
    gameDir: string,
    id: string,
    kind: BuildFileKind,
    name: string
  ): Promise<{ ok: boolean; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    return bridge.game.deleteInstanceFile(gameDir, id, kind, name)
  },


  async importInstanceFiles(
    gameDir: string,
    id: string,
    kind: BuildFileKind,
    items: { name: string; path?: string; data?: Uint8Array }[]
  ): Promise<{ ok: boolean; imported: number; skipped: number; names: string[]; message?: string }> {
    if (!bridge) return { ok: false, imported: 0, skipped: items.length, names: [], message: T('Главный процесс недоступен') }
    return bridge.game.importInstanceFiles(gameDir, id, kind, items)
  },

  async openInstanceFolder(gameDir: string, id: string, key?: string): Promise<{ ok: boolean; message?: string }> {
    if (!bridge) return { ok: false, message: T('Папки нет в браузерном режиме') }
    return bridge.game.openInstanceFolder(gameDir, id, key)
  },


  async repairInstance(gameDir: string, id: string): Promise<{ ok: boolean; message?: string }> {
    if (!bridge) return { ok: false, message: T('Главный процесс недоступен') }
    return bridge.game.repairInstance(gameDir, id)
  },


  async cleanLegacy(
    gameDir: string
  ): Promise<{ ok: boolean; removed: string[]; bytes: number }> {
    if (!bridge) return { ok: false, removed: [], bytes: 0 }
    const reply = await bridge.game.cleanLegacy(gameDir)
    return { ok: reply.ok, removed: reply.removed ?? [], bytes: reply.bytes ?? 0 }
  },

  cancelInstall: (): Promise<boolean> => Promise.resolve(bridge?.game.cancelInstall() ?? false),


  async loaderVersions(
    loader: LoaderType,
    mcVersion: string
  ): Promise<{ ok: boolean; versions: { version: string; stable: boolean }[]; updatedAt: number; message?: string }> {
    if (!bridge) return { ok: true, versions: [], updatedAt: Date.now() }
    return bridge.game.loaderVersions(loader, mcVersion)
  },

  async launch(options: {
    gameDir: string
    versionId: string
    accountId: string
    ram: number
    javaPath?: string
    fullscreen?: boolean
    width?: number
    height?: number
    showConsole?: boolean

    instanceId?: string
  }): Promise<{
    ok: boolean
    message?: string
    code?: string
    pid?: number
    javaPath?: string
    javaVersion?: string
    requiredJava?: number | null
    warning?: string
  }> {
    if (!bridge) return { ok: true, pid: 0 }
    return bridge.game.launch(options as unknown as Record<string, unknown>)
  },

  stop: (): Promise<boolean> => Promise.resolve(bridge?.game.stop() ?? false),


  async installStatus(): Promise<{ installing: boolean; progress: InstallProgress | null }> {
    if (!bridge) return { installing: false, progress: null }
    const reply = await bridge.game.installStatus()
    return {
      installing: Boolean(reply?.installing),
      progress: (reply?.progress as InstallProgress | null) ?? null
    }
  },

  onInstallProgress(cb: (p: InstallProgress) => void): () => void {
    if (!bridge) return () => {}
    return bridge.game.onInstallProgress(cb)
  },

  onLog(cb: (line: LogLine) => void): () => void {
    if (!bridge) return () => {}
    return bridge.game.onLog((line) =>
      cb({
        ...line,
        time: new Date().toLocaleTimeString(locale(), { hour12: false })
      })
    )
  },

  onExit(cb: (payload: { code: number | null }) => void): () => void {
    if (!bridge) return () => {}
    return bridge.game.onExit(cb)
  }
}




export const appApi = {
  async info(): Promise<AppInfo> {
    return ipc<AppInfo>(
      'app.info',
      {
        version: '0.1.0',
        platform: 'win32',
        arch: 'x64',
        userData: '',
        isDev: false,
        totalMem: 0,
        freeMem: 0,
        launcherMem: 0
      },
      [],
      5000
    )
  },


  setLanguage: (lang: string): Promise<string> =>
    Promise.resolve(bridge?.app.setLanguage(lang) ?? lang),

  consumeCrashReport: (): Promise<CrashReport | null> =>
    ipc<CrashReport | null>('app.consumeCrashReport', null, [], 5000),

  clearCrashReport: (): Promise<void> =>
    Promise.resolve(bridge?.app.clearCrashReport() ?? undefined),

  reportCrash: (report: Omit<CrashReport, 'id' | 'occurredAt'>): Promise<void> =>
    Promise.resolve(bridge?.app.reportCrash(report) ?? undefined)
}

export const shellApi = {
  open: (url: string): Promise<void> => Promise.resolve(bridge?.shell.openExternal(url)),


  showItem: (path: string): Promise<boolean> =>
    Promise.resolve(bridge?.shell.showItem(path) ?? false)
}

export const dialogApi = {
  pickDirectory: (): Promise<string | null> => Promise.resolve(bridge?.dialog.pickDirectory() ?? null)
}




const EMPTY_UPDATE_STATE: UpdateState = {
  checking: false,
  downloading: false,
  downloaded: false,
  installing: false,
  percent: 0,
  info: null,
  latest: null,
  error: null
}

export const updaterApi = {

  state: (): Promise<UpdateState> =>
    bridge ? bridge.updater.state() : Promise.resolve(EMPTY_UPDATE_STATE),


  subscribe: (cb: (event: UpdateEvent) => void): (() => void) => {
    if (!bridge) return () => {}
    return bridge.updater.subscribe(cb)
  },


  check: (): Promise<void> => Promise.resolve(bridge?.updater.check()),


  download: (): Promise<void> => Promise.resolve(bridge?.updater.download()),


  install: (): Promise<void> => Promise.resolve(bridge?.updater.install())
}

export const windowApi = {
  minimize: () => bridge?.window.minimize(),
  toggleMaximize: () => bridge?.window.toggleMaximize(),
  close: () => bridge?.window.close(),
  isMaximized: (): Promise<boolean> => Promise.resolve(bridge?.window.isMaximized() ?? false),
  setFullscreen: (value: boolean): Promise<boolean> =>
    Promise.resolve(bridge?.window.setFullscreen(value) ?? false)
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return T('0 Б')
  const units = [T('Б'), T('КБ'), T('МБ'), T('ГБ')]
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export function formatSpeed(bytesPerSecond: number): string {
  return T('{v}/с', { v: formatBytes(bytesPerSecond) })
}

export function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })
}
