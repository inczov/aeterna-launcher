import { app, shell } from 'electron'
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { downloadFile, isValid } from './util/http'
import { T } from './util/t'
import type { UpdateEvent, UpdatePayload, UpdateState } from '../../shared/update'

export type { UpdateEvent, UpdatePayload, UpdateState }

type GitHubRelease = {
  tag_name: string
  name: string | null
  body: string | null
  published_at: string | null
  html_url: string
  assets: { name: string; browser_download_url: string; size: number }[]
}

const RELEASE_URL = 'https://api.github.com/repos/inczov/aeterna-launcher/releases/latest'
const listeners = new Set<(event: UpdateEvent) => void>()
let state: UpdateState = {
  checking: false,
  downloading: false,
  downloaded: false,
  installing: false,
  percent: 0,
  info: null,
  latest: null,
  error: null
}
type InstallerInfo = { url: string; size?: number; sha512?: string }

const installerInfo = new Map<string, InstallerInfo>()
let downloadedPath: string | null = null
let downloadedInfo: InstallerInfo | null = null

async function resolveInstaller(release: GitHubRelease): Promise<InstallerInfo | null> {
  const version = release.tag_name.replace(/^v/, '')
  const cached = installerInfo.get(version)
  if (cached) return cached
  const installer = release.assets.find((asset) => /^Aeterna-Setup-.*\.exe$/i.test(asset.name))
    ?? release.assets.find((asset) => /\.exe$/i.test(asset.name))
  if (!installer) return null
  let sha512: string | undefined
  let size = installer.size
  const yml = release.assets.find((asset) => asset.name.toLowerCase() === 'latest.yml')
  if (yml) {
    try {
      const response = await fetch(yml.browser_download_url, {
        headers: { 'User-Agent': 'Aeterna-Launcher' },
        signal: AbortSignal.timeout(20000)
      })
      if (response.ok) {
        const text = await response.text()
        sha512 = /\bsha512:\s*([A-Za-z0-9+/=]+)/.exec(text)?.[1]
        const ymlSize = /^\s*size:\s*(\d+)/m.exec(text)?.[1]
        if (ymlSize) size = Number(ymlSize)
      }
    } catch {
    }
  }
  const info: InstallerInfo = { url: installer.browser_download_url, size, sha512 }
  installerInfo.set(version, info)
  return info
}

function emit(event: UpdateEvent): void {
  for (const listener of listeners) {
    try {
      listener(event)
    } catch {
    }
  }
}

function versionParts(value: string): number[] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value.trim())
  return match ? match.slice(1).map(Number) : null
}

function newerThan(remote: string, local: string): boolean {
  const a = versionParts(remote)
  const b = versionParts(local)
  if (!a || !b) throw new Error(T('Не удалось сравнить версии лаунчера'))
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i]
  }
  return false
}

export async function checkForUpdates(): Promise<void> {
  if (state.checking || state.downloading) return
  state = { ...state, checking: true, error: null }
  emit({ type: 'checking' })
  try {
    const response = await fetch(RELEASE_URL, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Aeterna-Launcher' },
      signal: AbortSignal.timeout(20000)
    })
    if (!response.ok) throw new Error(`GitHub: HTTP ${response.status}`)
    const release = await response.json() as GitHubRelease
    const installer = await resolveInstaller(release)
    const info: UpdatePayload = {
      version: release.tag_name.replace(/^v/, ''),
      releaseName: release.name || release.tag_name,
      releaseDate: release.published_at || '',
      notes: release.body || '',
      releaseUrl: release.html_url,
      installerUrl: installer?.url,
      installerSize: installer?.size
    }
    const available = newerThan(info.version, app.getVersion())
    const cached = downloadedPath
      ? await isValid(downloadedPath, undefined, installer?.size, installer?.sha512)
      : false
    const sameDownload = state.info?.version === info.version && cached
    if (!sameDownload) {
      downloadedPath = null
      downloadedInfo = null
    }
    state = {
      ...state, checking: false, latest: info, info: available ? info : null,
      downloaded: available && sameDownload, percent: available && sameDownload ? 100 : 0
    }
    emit({ type: 'release', info })
    emit(available ? { type: 'available', info } : { type: 'not-available' })
    if (available && sameDownload) emit({ type: 'downloaded', info })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    state = { ...state, checking: false, error: message }
    emit({ type: 'error', message })
  }
}

export async function downloadUpdate(): Promise<void> {
  if (state.downloading || state.downloaded) return
  const info = state.info
  try {
    if (!app.isPackaged || process.platform !== 'win32') {
      throw new Error(T('Установка обновлений доступна в собранной версии для Windows'))
    }
    if (!info?.installerUrl || !versionParts(info.version)) {
      throw new Error(T('В релизе GitHub нет установщика Windows'))
    }
    state = { ...state, downloading: true, percent: 0, error: null }
    const path = join(app.getPath('temp'), 'Aeterna-Updates', `Aeterna-Setup-${info.version}.exe`)
    let received = 0
    const expected = installerInfo.get(info.version)
    await downloadFile({
      url: info.installerUrl,
      dest: path,
      sha512: expected?.sha512,
      expectedSize: info.installerSize,
      onBytes: (bytes) => {
        received += bytes
        const total = info.installerSize || 0
        const percent = total ? Math.min(99, Math.round(received / total * 100)) : 0
        state = { ...state, percent }
        emit({ type: 'progress', percent, transferred: received, total })
      }
    })
    downloadedPath = path
    downloadedInfo = expected ?? null
    state = { ...state, downloading: false, downloaded: true, percent: 100 }
    emit({ type: 'downloaded', info })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    state = { ...state, downloading: false, error: message }
    emit({ type: 'error', message })
  }
}

export async function installUpdate(): Promise<void> {
  const installerPath = downloadedPath
  if (!state.downloaded || !installerPath) return
  if (process.platform !== 'win32' || !app.isPackaged) {
    try {
      const error = await shell.openPath(installerPath)
      if (error) throw new Error(error)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      state = { ...state, error: message }
      emit({ type: 'error', message })
    }
    return
  }
  if (!(await isValid(installerPath, undefined, downloadedInfo?.size, downloadedInfo?.sha512))) {
    downloadedPath = null
    downloadedInfo = null
    const message = T('Файл установщика повреждён. Скачайте обновление заново.')
    state = { ...state, downloaded: false, installing: false, percent: 0, error: message }
    emit({ type: 'error', message })
    return
  }
  try {
    const exePath = app.getPath('exe')
    const exeDir = dirname(exePath)
    const scriptPath = join(app.getPath('temp'), 'Aeterna-Update.cmd')
    const pidToken = String(process.pid)
    const batch = [
      '@echo off',
      ':wait',
      `tasklist /FI "PID eq ${pidToken}" /NH | findstr /I /C:"${pidToken}"`,
      'if errorlevel 1 goto install',
      'ping -n 1 127.0.0.1 >nul',
      'goto wait',
      ':install',
      `"${installerPath}" /S /D="${exeDir}"`,
      `start "" "${exePath}"`
    ].join('\r\n')
    await writeFile(scriptPath, batch, 'utf8')
    const child = spawn('cmd.exe', ['/d', '/c', scriptPath], {
      detached: true,
      windowsHide: true,
      stdio: 'ignore'
    })
    child.unref()
    app.exit(0)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    state = { ...state, error: message }
    emit({ type: 'error', message })
  }
}

export function updaterState(): UpdateState {
  return state
}

export function onUpdateEvent(listener: (event: UpdateEvent) => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
