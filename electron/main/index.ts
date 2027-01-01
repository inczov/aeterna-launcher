import { app, BrowserWindow, ipcMain, shell, nativeTheme } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { notifyAccountsChanged, registerIpc, setMainWindow } from './ipc'
import { autoRefreshAccounts } from './auth/profile'
import { checkForUpdates, downloadUpdate, updaterState } from './updater'
import { loadConfig } from './store/config'
import {
  connectDiscord,
  disconnectDiscord,
  setDiscordEnabled
} from './discord/rpc'
import { resolveDiscordClientId } from './discord/client-id'
import { safeExternalUrl } from './util/url'
import {
  clearCrashRestartGuard,
  hasCrashReport,
  recordCrashReport,
  registerMainCrashRecovery,
  restartAfterMainCrash
} from './crash-recovery'

import { T, setMainLanguage } from './util/t'
const isDev = !app.isPackaged
const DEV_SERVER = process.env.ELECTRON_RENDERER_URL

registerMainCrashRecovery()

app.commandLine.appendSwitch('js-flags', '--max-old-space-size=192')
app.commandLine.appendSwitch('renderer-process-limit', '1')
app.commandLine.appendSwitch(
  'disable-features',
  'IsolateOrigins,site-per-process,CalculateNativeWinOcclusion,Translate,BackForwardCache'
)

app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-extensions')
app.commandLine.appendSwitch('disable-default-apps')
app.commandLine.appendSwitch('no-first-run')

if (process.platform === 'win32') {
  app.setAppUserModelId('com.aeterna.launcher')
}

function appIcon(): string {
  const inProject = join(__dirname, '../../build/icon.png')
  if (isDev) return inProject
  const inPackage = join(process.resourcesPath, 'icon.png')
  return existsSync(inPackage) ? inPackage : inProject
}







let mainWindow: BrowserWindow | null = null
let rendererCrashTimes: number[] = []

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1040,
    minHeight: 660,
    show: false,
    frame: false,
    icon: appIcon(),
    backgroundColor: '#07070b',
    roundedCorners: true,
    center: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),

      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      webSecurity: true
    }
  })

  nativeTheme.themeSource = 'dark'

  const reveal = (): void => {
    if (!win.isDestroyed() && !win.isVisible()) win.show()
  }

  win.once('ready-to-show', reveal)
  win.webContents.once('did-finish-load', reveal)
  const revealTimer = setTimeout(reveal, 1500)
  win.once('closed', () => clearTimeout(revealTimer))

  win.webContents.on('console-message', (_e, level, message, line, source) => {
    if (level >= 2) console.warn(`[renderer] ${message} (${source}:${line})`)
  })
  win.webContents.on('render-process-gone', (_e, details) => {
    console.error(T('[renderer] процесс упал:'), details.reason)
    if (
      details.reason !== 'crashed' &&
      details.reason !== 'oom' &&
      details.reason !== 'abnormal-exit' &&
      details.reason !== 'launch-failed'
    ) return

    recordCrashReport({
      source: 'renderer',
      message: `Процесс интерфейса Aeterna завершился: ${details.reason}`,
      details: `Причина: ${details.reason}; код завершения: ${details.exitCode}`
    })

    const now = Date.now()
    rendererCrashTimes = rendererCrashTimes.filter((at) => now - at < 60_000)
    rendererCrashTimes.push(now)

    if (rendererCrashTimes.length >= 3) {
      restartAfterMainCrash(
        new Error('Процесс интерфейса несколько раз подряд завершился аварийно.'),
        `Последняя причина: ${details.reason}; код завершения: ${details.exitCode}`,
        'renderer'
      )
      return
    }



    setTimeout(() => {
      if (!win.isDestroyed()) win.webContents.reload()
    }, 350)
  })




  win.webContents.on('before-input-event', (_e, input) => {
    if (!isDev) return
    if (input.key === 'F5') {
      win.webContents.reload()
      return
    }
    const devtoolsKey =
      input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')
    if (devtoolsKey) win.webContents.toggleDevTools()
  })


  const openExternal = (url: string): void => {
    const safe = safeExternalUrl(url)
    if (safe) void shell.openExternal(safe)
  }




  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url)
    return { action: 'deny' }
  })


  win.webContents.on('will-navigate', (e, url) => {
    const allowed = DEV_SERVER ?? pathToFileURL(join(__dirname, '../renderer/index.html')).href
    const fileMode = allowed.startsWith('file:')
    let own = false
    if (fileMode) {
      own = url === allowed || url.startsWith(`${allowed}#`)
    } else {
      try {
        own = new URL(url).origin === new URL(allowed).origin
      } catch {
        own = false
      }
    }
    if (!own) {
      e.preventDefault()
      openExternal(url)
    }
  })

  if (isDev && DEV_SERVER) {
    void win.loadURL(DEV_SERVER)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  win.on('closed', () => {
    mainWindow = null
  })

  return win
}

function registerWindowIpc(): void {
  ipcMain.on('window:minimize', () => mainWindow?.minimize())
  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.on('window:close', () => mainWindow?.close())
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false)

  ipcMain.handle('window:set-fullscreen', (_e, value: boolean) => {
    mainWindow?.setFullScreen(value)
    return mainWindow?.isFullScreen() ?? false
  })
}

const SUPERVISED_ARG = '--aeterna-supervised'

function runSupervisedChild(): void {
  let stopping = false
  let restartCount = 0

  const start = (): void => {
    if (stopping) return
    const startedAt = Date.now()
    const args = process.argv.slice(1).filter((arg) => arg !== SUPERVISED_ARG)
    args.push(SUPERVISED_ARG)

    let child: ChildProcess
    try {
      child = spawn(process.execPath, args, {
        cwd: process.cwd(),
        stdio: 'ignore',
        windowsHide: true
      })
    } catch (error) {
      console.error('[Aeterna] Не удалось запустить контролируемый процесс:', error)
      stopping = true
      app.quit()
      return
    }

    child.once('error', (error) => {
      console.error('[Aeterna] Ошибка watchdog при запуске лаунчера:', error)
      stopping = true
      app.quit()
    })

    child.once('exit', (code, signal) => {
      if (stopping) return
      if (code === 0 && signal === null) {

        stopping = true
        app.quit()
        return
      }

      if (Date.now() - startedAt > 60_000) restartCount = 0
      restartCount += 1
      if (!hasCrashReport()) {
        recordCrashReport({
          source: 'main',
          message: 'Лаунчер аварийно завершился и был автоматически перезапущен.',
          details: `Код завершения: ${String(code)}; сигнал: ${String(signal)}; попытка восстановления: ${restartCount}`
        })
      }

      if (restartCount > 3) {
        console.error('[Aeterna] Watchdog остановлен после нескольких неудачных перезапусков.')
        stopping = true
        app.quit()
        return
      }

      setTimeout(start, 1_200)
    })
  }

  start()
}

if (app.isPackaged && !process.argv.includes(SUPERVISED_ARG)) {


  runSupervisedChild()
} else if (!app.requestSingleInstanceLock()) {

  console.warn(
    T('\n  Aeterna уже запущен - этот экземпляр закрывается.\n') +
      T('  Если окна нет, закрой старый процесс в диспетчере задач.\n')
  )
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })


  app.on('open-url', (event) => {
    event.preventDefault()
  })

  void app.whenReady().then(async () => {



    const stableTimer = setTimeout(clearCrashRestartGuard, 60_000)
    stableTimer.unref()

    setMainLanguage((await loadConfig()).language)
    registerWindowIpc()
    registerIpc()
    mainWindow = createWindow()
    setMainWindow(mainWindow)



    void loadConfig().then(async ({ discordEnabled }) => {
      const id = resolveDiscordClientId()
      if (!discordEnabled || !id) return
      setDiscordEnabled(true)
      await connectDiscord(id)
    })


    setTimeout(() => {
      void loadConfig().then(async ({ autoUpdate }) => {
        if (!autoUpdate) return
        await checkForUpdates()
        if (!app.isPackaged || process.platform !== 'win32') return
        if (!updaterState().info) return
        const win = mainWindow
        if (!win || win.isDestroyed() || !win.isVisible() || win.isMinimized()) return
        await downloadUpdate()
      }).catch(() => undefined)
    }, 2500)

    setInterval(() => {
      void loadConfig().then(({ autoUpdate }) => {
        if (autoUpdate) void checkForUpdates()
      })
    }, 4 * 60 * 60 * 1000).unref()





    setTimeout(() => {
      void autoRefreshAccounts()
        .then((changed) => {
          if (changed) notifyAccountsChanged()
        })
        .catch((err) => console.warn(T('[Aeterna] фоновое обновление аккаунтов:'), err))
    }, 1500)

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createWindow()
        setMainWindow(mainWindow)
      }
    })
  })


  app.on('will-quit', () => {
    void disconnectDiscord()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
