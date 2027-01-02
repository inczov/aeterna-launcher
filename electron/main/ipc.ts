import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import { basename, isAbsolute, join, relative, resolve } from 'node:path'
import AdmZip from 'adm-zip'
import {
  createOfflineAccount,
  loadAccounts,
  removeAccount,
  setActiveAccount,
  toggleFavourite,
  upsertAccount,
  type StoredAccount
} from './store/accounts'
import { loadConfig, saveConfig, type AppConfig } from './store/config'
import {
  errorCodeOf
} from './auth/microsoft'
import { loginWithMsmc, refreshWithMsmc } from './auth/msmc'
import {
  refreshProfile,
  setActiveCape,
  setActiveSkin,
  uploadSkin
} from './auth/profile'
import {
  checkForUpdates,
  downloadUpdate,
  installUpdate,
  onUpdateEvent,
  updaterState
} from './updater'

import { getManifest, getVersionJson } from './game/manifest'
import { loaderVersions, type LoaderId } from './game/loaders'
import { fetchJson } from './util/http'
import { skinUrl } from './util/skin'
import { safeExternalUrl } from './util/url'
import { safeJoin, safeSegment } from './util/safe-path'
import { RateLimiter } from './util/rate-limit'
import {
  cancelInstall,
  currentInstall,
  installVersion,
  installedVersions,
  isInstalling
} from './game/install'
import { startSession, playtime } from './playtime'
import { isRunning, launchGame, stopGame } from './game/launch'
import { createInstance, deleteInstance, duplicateInstance, listInstances, instancesDirExists, resolveDir, cleanLegacyVersions, importInstanceFolder, readInstanceMeta, instanceDir, updateInstanceMeta } from './game/instances'
import { installModpack } from './game/modpacks'
import { installProjectFile, listInstalledProjects } from './game/project-files'
import { listInstanceFolders } from './game/files'
import { getBuildStats, listBuildFiles, deleteBuildFile, setModEnabled, buildFolderPath, type BuildFileKind } from './game/build-info'
import { installLoader, readLoaderProfile, canInstallLoader } from './game/loaders'
import { mergeVersionJson } from './game/manifest'
import { detectJava, javaMatches, pickJava } from './game/java'
import { isVersionInstalled, layoutFor } from './game/paths'
import {
  getModpacks,
  getProjectPage,
  getProjects,
  searchCatalog,
  type CatalogQuery
} from './game/stats'
import {
  connectDiscord,
  discordStatus,
  setDiscordActivity,
  setDiscordEnabled,
  type DiscordActivity
} from './discord/rpc'
import { resolveDiscordClientId } from './discord/client-id'
import { askAi, type AiAskPayload } from './ai/service'
import { clearAiApiKey, getAiKeyStatus, saveAiApiKey } from './ai/key-store'
import { clearCrashReport, consumeCrashReport, recordCrashReport } from './crash-recovery'

import { T, setMainLanguage } from './util/t'
const send = (win: BrowserWindow | null, channel: string, payload: unknown): void => {  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

const DROP_EXTENSIONS: Record<BuildFileKind, string[]> = {
  mods: ['.jar', '.zip', '.jar.disabled', '.zip.disabled'],
  resourcepacks: ['.zip'],
  shaderpacks: ['.zip'],
  saves: ['.zip'],
  screenshots: ['.png', '.jpg', '.jpeg', '.webp']
}

let boundMainWindow: BrowserWindow | null = null

export function setMainWindow(win: BrowserWindow | null): void {
  boundMainWindow = win
}

const target = (): BrowserWindow | null =>
  boundMainWindow && !boundMainWindow.isDestroyed()
    ? boundMainWindow
    : (BrowserWindow.getAllWindows()[0] ?? null)

const loginLimiter = new RateLimiter(3, 60_000)
const accountLimiter = new RateLimiter(10, 60_000)

const limited = (limiter: RateLimiter, e: Electron.IpcMainInvokeEvent): boolean =>
  limiter.allow(`${e.sender.id}`)


export function notifyAccountsChanged(): void {
  send(target(), 'auth:accounts:changed', null)
}


const updateSubscribers = new Map<number, () => void>()


interface Failure {
  ok: false
  code: string
  message: string
}


function launcherMemory(): number {
  try {
    const metrics = app.getAppMetrics()
    const total = metrics.reduce((sum, m) => sum + (m.memory?.workingSetSize ?? 0), 0)
    return total * 1024
  } catch {
    return process.memoryUsage().rss
  }
}

const fail = (err: unknown): Failure => ({
  ok: false,
  code: errorCodeOf(err),
  message: err instanceof Error ? err.message : String(err)
})


function dataRootFor(gameDir: string, instanceDir: string, versionId: string): string {
  if (!instanceDir || instanceDir === gameDir) return gameDir
  if (existsSync(join(gameDir, 'versions', versionId))) return gameDir
  if (existsSync(join(instanceDir, 'versions', versionId))) return instanceDir
  return gameDir
}


function describeMsmcError(err: unknown): string {
  const raw =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? err.message
        : (err as { ts?: string })?.ts ?? String(err)

  const code = String(raw)
  const text: Record<string, string> = {
    'error.gui.closed': T('Окно входа закрыто - вход не завершён.'),
    'error.auth.microsoft': T('Microsoft не пустил - проверь логин и пароль.'),
    'error.auth.xboxLive': T('Не удалось войти в Xbox Live.'),
    'error.auth.xsts': T('Xbox Live отклонил вход.'),
    'error.auth.xsts.userNotFound': T('У аккаунта нет профиля Xbox Live. Создай его на xbox.com.'),
    'error.auth.xsts.bannedCountry':
      T('Аккаунт из страны, где Xbox Live недоступен.'),
    'error.auth.xsts.child':
      T('Аккаунт младше 18 лет - нужен Family, где аккаунт добавлен взрослым.'),
    'error.auth.xsts.child.SK':
      T('Аккаунт младше 18 лет: нужно открыть страницу Xbox и получить права от родителей.'),
    'error.auth.minecraft.login': T('Minecraft не принял токен Xbox Live.'),
    'error.auth.minecraft.profile': T('У аккаунта нет профиля Minecraft.')
  }

  if (text[code]) return text[code]
  if (code.startsWith('error.auth.xsts')) {
    return T('Xbox Live отклонил вход: ') + code
  }
  return code.startsWith('error.') ? T('Не удалось войти ({code})', { code }) : code
}

export function registerIpc(): void {


  ipcMain.handle('ai:ask', async (_e, payload: AiAskPayload) => askAi(payload))

  ipcMain.handle('ai:key-status', () => getAiKeyStatus())
  ipcMain.handle('ai:key:save', async (_e, key: string) => saveAiApiKey(key))
  ipcMain.handle('ai:key:clear', () => clearAiApiKey())

  ipcMain.handle('app:crash-report:consume', () => consumeCrashReport())
  ipcMain.handle('app:crash-report:clear', () => clearCrashReport())
  ipcMain.handle('app:crash-report:report', (_e, report: {
    source?: 'main' | 'renderer'
    message?: string
    stack?: string
    details?: string
  }) => {
    recordCrashReport({
      source: report?.source === 'main' ? 'main' : 'renderer',
      message: report?.message ?? 'Неизвестная ошибка интерфейса',
      stack: report?.stack,
      details: report?.details
    })
  })

  ipcMain.handle('app:set-language', async (_e, lang: string) => {
    const next = setMainLanguage(lang)
    await saveConfig({ language: next }).catch(() => undefined)
    return next
  })

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    previewStats: process.argv.includes('--preview-stats'),
    platform: process.platform,
    arch: process.arch,
    userData: app.getPath('userData'),
    isDev: !app.isPackaged,

    totalMem: os.totalmem(),

    freeMem: os.freemem(),

    launcherMem: launcherMemory()
  }))


  ipcMain.handle('shell:open-external', (_e, url: string) => {
    const safe = safeExternalUrl(url)
    if (!safe) return false
    void shell.openExternal(safe)
    return true
  })


  ipcMain.handle('shell:show-item', (_e, path: string) => {
    if (typeof path !== 'string' || !path.trim() || !isAbsolute(path) || !existsSync(path)) {
      return false
    }
    shell.showItemInFolder(path)
    return true
  })

  ipcMain.handle('dialog:pick-directory', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })
    return res.canceled ? null : res.filePaths[0]
  })




  ipcMain.handle('update:subscribe', (e) => {
    const id = e.sender.id
    const prev = updateSubscribers.get(id)
    if (prev) prev()
    const off = onUpdateEvent((event) => {
      if (!e.sender.isDestroyed()) e.sender.send('update:event', event)
    })
    updateSubscribers.set(id, off)
    e.sender.once('destroyed', () => {
      updateSubscribers.get(id)?.()
      updateSubscribers.delete(id)
    })
  })


  ipcMain.handle('update:state', () => updaterState())


  ipcMain.handle('update:check', () => checkForUpdates())


  ipcMain.handle('update:download', () => downloadUpdate())


  ipcMain.handle('update:install', () => installUpdate())



  ipcMain.handle('config:get', () => loadConfig())


  ipcMain.handle('config:set', (_e, patch: Record<string, unknown>) => {
    const safe: Partial<AppConfig> = {}
    if (typeof patch?.autoUpdate === 'boolean') {
      safe.autoUpdate = patch.autoUpdate
    }
    if (typeof patch?.lastVersion === 'string' && patch.lastVersion.length <= 64) {
      safe.lastVersion = patch.lastVersion
    }
    if (typeof patch?.discordEnabled === 'boolean') {
      safe.discordEnabled = patch.discordEnabled
    }
    return saveConfig(safe)
  })




  ipcMain.handle('stats:modpacks', async (_e, force?: boolean) => {
    try {
      return await getModpacks(force === true)
    } catch (err) {
      return {
        ok: false,
        data: [],
        fetchedAt: 0,
        warning: err instanceof Error ? err.message : String(err)
      }
    }
  })


  ipcMain.handle('stats:projects', async (_e, slugs: string[], force?: boolean) => {
    try {
      return await getProjects(Array.isArray(slugs) ? slugs : [], force === true)
    } catch (err) {
      return {
        ok: false,
        data: {},
        fetchedAt: 0,
        warning: err instanceof Error ? err.message : String(err)
      }
    }
  })


  ipcMain.handle('stats:search', async (_e, query: CatalogQuery) => {
    try {
      return { ok: true as const, ...(await searchCatalog(query)) }
    } catch (err) {
      return {
        ok: false as const,
        hits: [],
        total: 0,
        warning: err instanceof Error ? err.message : String(err)
      }
    }
  })


  ipcMain.handle('stats:project', async (_e, slug: string) => {
    try {
      return { ok: true as const, page: await getProjectPage(String(slug ?? '')) }
    } catch (err) {
      return {
        ok: false as const,
        page: null,
        warning: err instanceof Error ? err.message : String(err)
      }
    }
  })




  ipcMain.handle('discord:status', async () => {
    const id = resolveDiscordClientId()
    const status = discordStatus()

    return {
      ...status,
      configured: id !== '',
      masked: ''
    }
  })

  ipcMain.handle('discord:connect', async (_e, enabled: boolean) => {
    try {
      const id = resolveDiscordClientId()
      if (!enabled) {
        setDiscordEnabled(false)
        await saveConfig({ discordEnabled: false })
        const status = discordStatus()
        return { ...status, configured: id !== '', masked: '' }
      }

      setDiscordEnabled(true)
      await saveConfig({ discordEnabled: true })
      const status = await connectDiscord(id)
      return { ...status, configured: true, masked: '' }
    } catch (err) {
      return {
        ...discordStatus(),
        error: err instanceof Error ? err.message : String(err)
      }
    }
  })

  ipcMain.handle('discord:activity', (_e, payload: DiscordActivity) => {
    setDiscordActivity({
      name: typeof payload?.name === 'string' ? payload.name : undefined,
      details: typeof payload?.details === 'string' ? payload.details : undefined,
      state: typeof payload?.state === 'string' ? payload.state : undefined,
      gameVersion:
        typeof payload?.gameVersion === 'string' ? payload.gameVersion : null,
      playing: payload?.playing === true
    })
  })




  ipcMain.handle('auth:client-id:status', async () => {
    return {

      configured: true,

      builtin: true,
      masked: 'msmc'
    }
  })




  ipcMain.handle('auth:msmc:login', async (e) => {
    if (!limited(loginLimiter, e)) {
      return fail(new Error(T('Слишком много попыток входа. Подождите минуту.')))
    }
    try {
      const account = await loginWithMsmc((stage) => {
        send(target(), 'auth:msmc:progress', stage)
      })
      return { ok: true as const, account: publicAccount(account) }
    } catch (err) {
      return {
        ok: false as const,
        code: errorCodeOf(err),
        message: describeMsmcError(err)
      }
    }
  })

  ipcMain.handle('auth:accounts:list', async () => {
    const data = await loadAccounts()
    const needsRelogin = data.accounts
      .filter((a) => a.mcTokenExpires < Date.now())
      .map((a) => a.id)
    const accounts = data.accounts.map((a) => publicAccount(a))
    return {


      accounts,
      activeId: data.activeId,
      needsRelogin
    }
  })

  ipcMain.handle('auth:accounts:remove', async (_e, id: string) =>
    publicSnapshot(await removeAccount(id))
  )


  ipcMain.handle('auth:accounts:skin', async (_e, id: string) => {
    const data = await loadAccounts()
    const account = data.accounts.find((a) => a.id === id)
    if (!account) return null
    if (account.skinUrl) return skinUrl(account.skinUrl)
    if (account.offline || !account.mcToken) return null
    if (account.mcTokenExpires < Date.now()) return null

    try {
      const profile = await fetchJson<{ skins?: { url: string }[] }>(
        'https://api.minecraftservices.com/minecraft/profile',
        undefined,
        { authorization: `Bearer ${account.mcToken}` }
      )
      const url = skinUrl(profile?.skins?.[0]?.url)
      if (url) await upsertAccount({ ...account, skinUrl: url })
      return url ?? null
    } catch {
      return null
    }
  })


  ipcMain.handle('auth:accounts:offline', async (e, username: string) => {
    if (!limited(accountLimiter, e)) {
      return { ok: false as const, message: T('Слишком много попыток. Подождите минуту.') }
    }
    try {
      const account = await createOfflineAccount(username)
      const data = await loadAccounts()
      return { ok: true as const, account: publicAccount(account), data: publicSnapshot(data) }
    } catch (err) {
      return { ok: false as const, message: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('auth:accounts:set-active', async (_e, id: string | null) =>
    publicSnapshot(await setActiveAccount(id))
  )

  ipcMain.handle('auth:accounts:favourite', async (_e, id: string) =>
    publicSnapshot(await toggleFavourite(id))
  )

  ipcMain.handle('auth:accounts:refresh', async (e, id: string) => {
    if (!limited(accountLimiter, e)) {
      return fail(new Error(T('Слишком много попыток обновления. Подождите минуту.')))
    }
    const data = await loadAccounts()
    const account = data.accounts.find((a) => a.id === id)
    if (!account) return fail(new Error(T('Аккаунт не найден')))

    try {
      const updated = await refreshWithMsmc(account)
      return { ok: true as const, account: publicAccount(updated) }
    } catch (err) {
      return fail(err)
    }
  })




  const profileOp = async (
    op: () => Promise<StoredAccount>
  ): Promise<{ ok: true; account: ReturnType<typeof publicAccount> } | Failure> => {
    try {
      const account = await op()
      return { ok: true as const, account: publicAccount(account) }
    } catch (err) {
      return fail(err)
    }
  }


  ipcMain.handle('auth:accounts:profile', (_e, id: string) =>
    profileOp(() => refreshProfile(id))
  )


  ipcMain.handle('auth:accounts:set-cape', (_e, id: string, capeId: string | null) =>
    profileOp(() => setActiveCape(id, capeId))
  )


  ipcMain.handle('auth:accounts:set-skin', (_e, id: string, skinId: string) =>
    profileOp(() => setActiveSkin(id, skinId))
  )


  ipcMain.handle(
    'auth:accounts:upload-skin',
    async (_e, id: string, variant: 'classic' | 'slim') => {
      const picked = await dialog.showOpenDialog({
        title: variant === 'slim' ? T('Выбери slim-скин (PNG)') : T('Выбери скин (PNG)'),
        filters: [{ name: T('Изображение PNG'), extensions: ['png'] }],
        properties: ['openFile']
      })
      const file = picked.filePaths[0]
      if (picked.canceled || !file) return fail(new Error(T('Файл не выбран')))
      return await profileOp(() => uploadSkin(id, file, variant))
    }
  )



  ipcMain.handle('java:detect', async () => detectJava())

  ipcMain.handle(
    'java:recommended',
    async (_e, requiredMajor: number | null, preferred?: string) => {
      const all = await detectJava()
      const chosen =
        (preferred && all.find((j) => j.path === preferred)) || pickJava(all, requiredMajor)
      return { info: chosen, matches: javaMatches(chosen, requiredMajor), required: requiredMajor }
    }
  )



  ipcMain.handle('game:default-dir', () => join(app.getPath('appData'), '.minecraft', 'aeterna'))

  ipcMain.handle('game:manifest', async (_e, gameDir: string) => {
    const manifest = await getManifest(gameDir)
    const installed = new Set(await installedVersions(gameDir))

    try {
      for (const instance of await listInstances(gameDir)) {
        if (instance.installed && instance.versionId) installed.add(instance.versionId)
      }
    } catch {
    }
    return {
      latest: manifest.latest,
      versions: manifest.versions.map((v) => ({
        id: v.id,
        type: v.type,
        releaseTime: v.releaseTime,
        installed: installed.has(v.id)
      }))
    }
  })

  ipcMain.handle(
    'game:version:meta',
    async (_e, gameDir: string, versionId: string, instanceId?: string) => {

      const dir = resolveDir(gameDir, instanceId)
      const dataRoot = dataRootFor(gameDir, dir, versionId)
      const { json } = await getVersionJson(dataRoot, versionId)
      const layout = layoutFor(dir, versionId, dataRoot)
      const installed = await isVersionInstalled(layout, json)
      return {
        id: json.id,
        type: json.type,
        mainClass: json.mainClass,
        assetIndex: json.assetIndex.id,
        requiredJava: json.javaVersion?.majorVersion ?? null,
        libraries: json.libraries?.length ?? 0,
        installed
      }
    }
  )

  ipcMain.handle(
    'game:install',
    async (_e, gameDir: string, versionId: string, instanceId?: string) => {
      const win = target()
      try {

        const dir = resolveDir(gameDir, instanceId)
        const meta = instanceId ? await readInstanceMeta(instanceDir(gameDir, instanceId)) : null

        const id = versionId || meta?.versionId || ''
        if (!id) throw new Error(T('У сборки не указана версия Minecraft'))

        const dataRoot = dataRootFor(gameDir, dir, id)



        if (meta && meta.loader !== 'Vanilla' && !canInstallLoader(meta.loader as LoaderId)) {
          throw new Error(
            T('Сборки на {loader} пока не запускаются: нужен установщик загрузчика. Создай сборку на Fabric или Vanilla.', { loader: meta.loader })
          )
        }

        await installVersion(
          dir,
          id,
          (progress) => {
            send(win, 'game:install-progress', progress)
          },

          dataRoot
        )


        if (meta && meta.loader !== 'Vanilla' && meta.loaderVersion) {
          const layout = layoutFor(dir, id, dataRoot)
          const loaderLabel = T('Ставим {loader} {loaderVersion}', { loader: meta.loader, loaderVersion: meta.loaderVersion })



          send(win, 'game:install-progress', {
            phase: 'loader',
            progress: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            file: T('Подключаем {loader} {loaderVersion}…', { loader: meta.loader, loaderVersion: meta.loaderVersion }),
            label: loaderLabel,
            category: 'library',
            filesDone: 0,
            filesTotal: 0,
            speedBytesPerSecond: 0,
            versionId: id
          })

          await installLoader(
            layout,
            meta.loader as LoaderId,
            meta.loaderVersion,
            id,
            (file, done, total) => {
              send(win, 'game:install-progress', {
                phase: 'loader',
                progress: total > 0 ? done / total : 0,
                downloadedBytes: 0,
                totalBytes: 0,
                file: file.label,
                label: loaderLabel,
                category: 'library',
                filesDone: done,
                filesTotal: total,
                speedBytesPerSecond: 0,
                versionId: id
              })
            }
          )


          send(win, 'game:install-progress', {
            phase: 'done',
            progress: 1,
            downloadedBytes: 0,
            totalBytes: 0,
            file: T('Готово'),
            label: T('Minecraft {id} и {loader} {loaderVersion} готовы', { id, loader: meta.loader, loaderVersion: meta.loaderVersion }),
            category: 'meta',
            filesDone: 0,
            filesTotal: 0,
            speedBytesPerSecond: 0,
            versionId: id
          })
        }

        return { ok: true as const }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)

        send(win, 'game:install-progress', {
          phase: 'error',
          progress: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          file: message,
          category: 'meta',
          filesDone: 0,
          filesTotal: 0,
          speedBytesPerSecond: 0,
          versionId,
          error: message
        })
        return fail(err)
      }
    }
  )

  ipcMain.handle('game:install:cancel', () => cancelInstall())

  ipcMain.handle('game:installing', () => isInstalling())


  ipcMain.handle('game:install-status', () => ({
    ok: true as const,
    installing: isInstalling(),
    progress: currentInstall()
  }))


  ipcMain.handle(
    'game:loader-versions',
    async (_e, loader: LoaderId, mcVersion: string) => {
      try {
        const versions = await loaderVersions(loader, mcVersion)
        return { ok: true as const, versions, updatedAt: Date.now() }
      } catch (err) {
        return {
          ok: false as const,
          versions: [] as { version: string; stable: boolean }[],
          updatedAt: Date.now(),
          message: err instanceof Error ? err.message : String(err)
        }
      }
    }
  )



  ipcMain.handle('game:launch', async (_e, options: Record<string, unknown>) => {
    const win = target()
    const data = await loadAccounts()
    const account = data.accounts.find((a) => a.id === options.accountId)
    if (!account) return fail(new Error(T('Аккаунт не найден')))


    let token = account.mcToken
    if (!account.offline && account.mcTokenExpires < Date.now()) {
      try {
        const refreshed = await refreshWithMsmc(account)
        token = refreshed.mcToken
      } catch (err) {
        return fail(err)
      }
    }

    try {

      const gameDir = typeof options.gameDir === 'string' ? options.gameDir : ''
      if (!gameDir.trim()) return fail(new Error(T('Путь к папке игры не указан')))
      const localDir = resolveDir(gameDir, options.instanceId as string | undefined)
      const meta = options.instanceId
        ? await readInstanceMeta(instanceDir(gameDir, options.instanceId as string))
        : null
      const dir = meta?.externalPath || localDir
      if (meta?.externalPath && !existsSync(dir)) throw new Error(T('Исходная папка недоступна'))
      const versionId = meta?.versionId || (options.versionId as string)
      if (typeof versionId !== 'string' || versionId.trim() === '') {
        return fail(new Error(T('Версия не указана')))
      }

      const dataRoot = dataRootFor(gameDir, dir, versionId)
      const { json } = await getVersionJson(dataRoot, versionId)



      const profile = await readLoaderProfile(dir)
      const launchJson = profile ? mergeVersionJson(json, profile) : json


      let finish: (() => void) | undefined
      const result = await launchGame(
        launchJson,
        {
          gameDir: dir,
          versionId,
          dataDir: dataRoot,
          ram: meta?.memory ?? Number(options.ram ?? 4096),
          javaPath: typeof options.javaPath === 'string' ? options.javaPath : undefined,
          fullscreen: meta?.fullscreen ?? Boolean(options.fullscreen),
          width: meta?.width ?? Number(options.width ?? 1280),
          height: meta?.height ?? Number(options.height ?? 720),
          versionType: typeof options.versionType === 'string' ? options.versionType : undefined,
          showConsole: Boolean(options.showConsole),
          account: { ...account, mcToken: token }
        },
        (line) => send(win, 'game:log', line),
        (code) => { finish?.(); send(win, 'game:exit', { code }) }
      )
      if (result.pid > 0) finish = startSession(String(options.instanceId || versionId), meta?.name || versionId)


      if (options.instanceId) {
        void updateInstanceMeta(
          gameDir,
          options.instanceId as string,
          { lastLaunch: Date.now() }
        ).catch(() => {
        })
      }

      return { ok: true as const, ...result }
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle('game:playtime', playtime)
  ipcMain.handle('game:stop', () => stopGame())
  ipcMain.handle('game:running', () => isRunning())




  ipcMain.handle('game:instances', async (_e, gameDir: string) => {
    try {
      const dirOk = await instancesDirExists(gameDir)
      return { ok: true as const, dirOk, instances: await listInstances(gameDir) }
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(
    'game:instance:create',
    async (
      _e,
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
    ) => {
      try {
        const instance = await createInstance(gameDir, meta)
        return { ok: true as const, instance }
      } catch (err) {
        return fail(err)
      }
    }
  )


  ipcMain.handle(
    'game:instance:update',
    async (
      _e,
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
        iconUrl?: string | null
        iconBg?: string | null
        iconSymbol?: string | null
      }
    ) => {
      try {
        const instance = await updateInstanceMeta(gameDir, id, patch)
        return { ok: true as const, instance }
      } catch (err) {
        return fail(err)
      }
    }
  )


  ipcMain.handle(
    'game:instance:import',
    async (_e, gameDir: string, sourceDir: string, name?: string) => {
      try {
        const instance = await importInstanceFolder(gameDir, sourceDir, name)
        return { ok: true as const, instance }
      } catch (err) {
        return fail(err)
      }
    }
  )

  ipcMain.handle('game:instance:delete', async (_e, gameDir: string, id: string) => {
    try {
      await deleteInstance(gameDir, id)
      return { ok: true as const }
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(
    'game:instance:external-list',
    async (_e, _gameDir, sourceDir: string) => {
      try {
        let entries: string[] = []
        try {
          entries = (await readdir(resolve(sourceDir), { withFileTypes: true }))
            .filter((d) => d.isDirectory())
            .map((d) => d.name)
        } catch {
          entries = []
        }
        const builds: { name: string; path: string }[] = []
        for (const name of entries) {
          const path = join(sourceDir, name)
          let looksLike = false
          try {
            const top = await stat(join(path, 'loader.json'))
            if (top.isFile()) looksLike = true
          } catch {
            looksLike = false
          }
          if (!looksLike) {
            try {
              await stat(join(path, 'versions'))
              looksLike = true
            } catch {
              looksLike = false
            }
          }
          if (!looksLike) {
            try {
              await stat(join(path, 'instance.json'))
              looksLike = true
            } catch {
              looksLike = false
            }
          }
          if (looksLike) builds.push({ name, path })
        }
        return { ok: true as const, builds }
      } catch (err) {
        return fail(err)
      }
    }
  )

  ipcMain.handle('game:instance:discover-external', async (_e, folder?: string) => {
    try {
      const { discoverLaunchers } = await import('./game/import-other')
      const launchers = await discoverLaunchers(folder)
      return { ok: true as const, launchers }
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(
    'game:instance:import-external',
    async (_e, gameDir: string, build: unknown, mode: 'copy' | 'direct') => {
      try {
        const mod = await import('./game/import-other')
        const info = await mod.importExternalBuild(build as import('./game/import-other').ExternalBuild, mode, gameDir)
        return { ok: true as const, instance: info }
      } catch (err) {
        return fail(err)
      }
    }
  )


  ipcMain.handle('game:instance:duplicate', async (_e, gameDir: string, id: string) => {
    try {
      const instance = await duplicateInstance(gameDir, id)
      return { ok: true as const, instance }
    } catch (err) {
      return fail(err)
    }
  })


  ipcMain.handle('game:instance:export', async (_e, gameDir: string, id: string) => {
    try {
      const dir = resolveDir(gameDir, id)
      const meta = await readInstanceMeta(instanceDir(gameDir, id))
      const name = (meta?.name || id).replace(/[\\/:*?"<>|]/g, '-')
      const picked = await dialog.showSaveDialog({
        title: T('Экспортировать сборку'),
        defaultPath: join(app.getPath('documents'), `${name}.zip`),
        filters: [{ name: T('Архив сборки'), extensions: ['zip'] }]
      })
      if (picked.canceled || !picked.filePath) return { ok: true as const, canceled: true }

      const zip = new AdmZip()
      const skip = new Set(['versions', 'libraries', 'assets', 'natives', 'logs', 'crash-reports'])
      zip.addLocalFolder(dir, '', (filePath) => {
        const rel = relative(dir, filePath)
        if (!rel) return true
        const top = rel.split(/[\\/]/)[0].toLowerCase()
        return !skip.has(top)
      })
      zip.writeZip(picked.filePath)
      return { ok: true as const, path: picked.filePath }
    } catch (err) {
      return fail(err)
    }
  })


  ipcMain.handle('game:modpack:install', async (_e, gameDir: string, slug: string, iconUrl?: string) => {
    const win = target()
    try {
      const instance = await installModpack(
        gameDir,
        slug,
        (progress) => {
          send(win, 'game:modpack-progress', progress)
        },
        iconUrl
      )
      return { ok: true as const, instance }
    } catch (err) {
      return fail(err)
    }
  })


  ipcMain.handle(
    'game:project:install',
    async (_e, gameDir: string, instanceId: string, slug: string, projectType: string) => {
      try {
        return await installProjectFile(gameDir, instanceId, slug, projectType)
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : String(err)
        }
      }
    }
  )


  ipcMain.handle(
    'game:project:installed',
    async (_e, gameDir: string, instanceId: string) => {
      try {
        return { ok: true as const, ...(await listInstalledProjects(gameDir, instanceId)) }
      } catch (err) {
        return {
          ok: false as const,
          projectIds: [] as string[],
          slugs: [] as string[],
          message: err instanceof Error ? err.message : String(err)
        }
      }
    }
  )


  ipcMain.handle('game:instance:folders', async (_e, gameDir: string, id: string) => {
    try {
      const dir = resolveDir(gameDir, id)
      return { ok: true as const, folders: await listInstanceFolders(dir) }
    } catch (err) {
      return fail(err)
    }
  })


  ipcMain.handle('game:instance:stats', async (_e, gameDir: string, id: string) => {
    try {
      const dir = resolveDir(gameDir, id)
      const meta = await readInstanceMeta(instanceDir(gameDir, id))
      const stats = await getBuildStats(dir)


      let javaRequired: number | null = null
      let javaVersion: string | null = null
      let javaInstalled = false
      try {
        const versionId = meta?.versionId ?? ''
        if (versionId) {


          const withTimeout = async <T>(work: Promise<T>): Promise<T | null> => {
            let timer: ReturnType<typeof setTimeout> | undefined
            const guard = new Promise<null>((resolve) => {
              timer = setTimeout(() => resolve(null), 5000)
            })
            try {
              return await Promise.race([work, guard])
            } finally {
              clearTimeout(timer)
            }
          }

          const dataRoot = dataRootFor(gameDir, dir, versionId)
          const version = await withTimeout(getVersionJson(dataRoot, versionId))
          const detected = await withTimeout(detectJava())

          if (version) {
            javaRequired = version.json.javaVersion?.majorVersion ?? null
          }
          if (detected) {
            const picked = pickJava(detected, javaRequired) ?? detected[0] ?? null
            javaInstalled = Boolean(picked)
            javaVersion = picked ? picked.version : null
          }
        }
      } catch {
      }

      return {
        ok: true as const,
        stats,
        meta,
        javaRequired,
        javaVersion,
        javaInstalled
      }
    } catch (err) {
      return fail(err)
    }
  })


  ipcMain.handle(
    'game:instance:files',
    async (_e, gameDir: string, id: string, kind: BuildFileKind) => {
      try {
        const dir = resolveDir(gameDir, id)
        return { ok: true as const, files: await listBuildFiles(dir, kind) }
      } catch (err) {
        return fail(err)
      }
    }
  )


  ipcMain.handle('game:instance:mod-enabled', async (_e, gameDir: string, id: string, name: string, enabled: boolean) => {
    try {
      await setModEnabled(resolveDir(gameDir, id), name, enabled)
      return { ok: true as const }
    } catch (err) {
      return fail(err)
    }
  })

  ipcMain.handle(
    'game:instance:delete-file',
    async (_e, gameDir: string, id: string, kind: BuildFileKind, name: string) => {
      try {
        const dir = resolveDir(gameDir, id)
        await deleteBuildFile(dir, kind, name)

        if (kind === 'mods') {
          const stats = await getBuildStats(dir)
          await updateInstanceMeta(gameDir, id, { mods: stats.mods })
        }
        return { ok: true as const }
      } catch (err) {
        return fail(err)
      }
    }
  )


  ipcMain.handle(
    'game:instance:import-files',
    async (
      _e,
      gameDir: string,
      id: string,
      kind: BuildFileKind,
      items: { name: string; path?: string; data?: Uint8Array }[]
    ) => {
      try {
        const dir = resolveDir(gameDir, id)
        const target = buildFolderPath(dir, kind)
        if (!target) throw new Error(T('Неизвестная папка сборки'))
        if (!Array.isArray(items) || items.length === 0) {
          return { ok: true as const, imported: 0, skipped: 0, names: [] as string[] }
        }
        await mkdir(target, { recursive: true })
        const allowed = DROP_EXTENSIONS[kind] ?? []
        const imported: string[] = []
        let skipped = 0
        for (const item of items) {
          const clean = safeSegment(basename(String(item?.name ?? item?.path ?? '')), '')
          if (!clean) { skipped++; continue }
          const lower = clean.toLowerCase()
          if (allowed.length && !allowed.some((ext) => lower.endsWith(ext))) { skipped++; continue }
          let dest = safeJoin(target, clean)
          if (!dest) { skipped++; continue }
          const data = item?.data instanceof Uint8Array ? Buffer.from(item.data) : null
          if (!item?.path && !data) { skipped++; continue }
          let suffix = 0
          while (dest && existsSync(dest) && suffix < 50) {
            suffix++
            const dot = clean.lastIndexOf('.')
            const candidate = dot > 0
              ? `${clean.slice(0, dot)} (${suffix})${clean.slice(dot)}`
              : `${clean} (${suffix})`
            dest = safeJoin(target, candidate)
          }
          if (!dest || existsSync(dest)) { skipped++; continue }
          if (data) await writeFile(dest, data)
          else {
            const info = await stat(item.path as string)
            if (!info.isFile()) { skipped++; continue }
            await copyFile(item.path as string, dest)
          }
          imported.push(basename(dest))
        }
        if (kind === 'mods' && imported.length) {
          const stats = await getBuildStats(dir)
          await updateInstanceMeta(gameDir, id, { mods: stats.mods })
        }
        return { ok: true as const, imported: imported.length, skipped, names: imported }
      } catch (err) {
        return fail(err)
      }
    }
  )

  ipcMain.handle('game:instance:open', async (_e, gameDir: string, id: string, key?: string) => {
    try {
      const dir = resolveDir(gameDir, id)
      const path = buildFolderPath(dir, key ?? 'root')
      if (!path) throw new Error(T('Неизвестная папка сборки'))
      await mkdir(path, { recursive: true })
      const error = await shell.openPath(path)
      if (error) throw new Error(error)
      return { ok: true as const }
    } catch (err) {
      return fail(err)
    }
  })


  ipcMain.handle('game:instance:repair', async (_e, gameDir: string, id: string) => {
    const win = target()
    try {
      const dir = resolveDir(gameDir, id)
      const meta = await readInstanceMeta(instanceDir(gameDir, id))
      const versionId = meta?.versionId ?? ''
      if (!versionId) throw new Error(T('У сборки не указана версия Minecraft'))

      const dataRoot = dataRootFor(gameDir, dir, versionId)

      await installVersion(
        dir,
        versionId,
        (progress) => {
          send(win, 'game:install-progress', progress)
        },
        dataRoot,
        'repair'
      )


      if (meta && meta.loader !== 'Vanilla' && meta.loaderVersion && !(await readLoaderProfile(dir))) {
        await installLoader(
          layoutFor(dir, versionId, dataRoot),
          meta.loader as LoaderId,
          meta.loaderVersion,
          versionId
        )
      }

      return { ok: true as const }
    } catch (err) {
      return fail(err)
    }
  })


  ipcMain.handle('game:storage:clean', async (_e, gameDir: string) => {
    try {
      const result = await cleanLegacyVersions(gameDir)
      return { ok: true as const, ...result }
    } catch (err) {
      return fail(err)
    }
  })
}


type AccountStore = Awaited<ReturnType<typeof loadAccounts>>

function publicSnapshot(data: AccountStore): {
  accounts: Omit<StoredAccount, 'mcToken' | 'refreshToken'>[]
  activeId: string | null
} {
  return {
    accounts: data.accounts.map((a) => publicAccount(a)),
    activeId: data.activeId
  }
}


export function publicAccount<T extends { mcToken: string; refreshToken: string }>(
  account: T
): Omit<T, 'mcToken' | 'refreshToken'> {
  const { mcToken: _m, refreshToken: _r, ...rest } = account


  if ('skinUrl' in rest && typeof rest.skinUrl === 'string') {
    ;(rest as { skinUrl?: string }).skinUrl = skinUrl(rest.skinUrl)
  }
  return rest
}
