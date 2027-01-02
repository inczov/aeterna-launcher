import { app } from 'electron'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { fetchInstaller, verified, type InstallerInfo } from './installer'
import { T } from './util/t'
import type { UpdateEvent, UpdatePayload, UpdateState } from '../../shared/update'

export type { UpdateEvent, UpdatePayload, UpdateState }

type GitHubRelease = {
  tag_name: string
  name: string | null
  body: string | null
  published_at: string | null
  html_url: string
  assets: { name: string; browser_download_url: string; size: number; digest?: string }[]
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
let installer: InstallerInfo | null = null
let downloadedPath: string | null = null

function resolveInstaller(release: GitHubRelease): InstallerInfo | null {
  const version = release.tag_name.replace(/^v/, '')
  const asset = release.assets.find(a => a.name === `Aeterna-Setup-${version}.exe`)
  return asset ? { url: asset.browser_download_url, size: asset.size, digest: asset.digest ?? '' } : null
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
  if (state.checking || state.downloading || state.installing) return
  state = { ...state, checking: true, error: null }
  emit({ type: 'checking' })
  try {
    const response = await fetch(RELEASE_URL, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Aeterna-Launcher' },
      signal: AbortSignal.timeout(20000)
    })
    if (!response.ok) throw new Error(`GitHub: HTTP ${response.status}`)
    const release = await response.json() as GitHubRelease
    const candidate = resolveInstaller(release)
    const info: UpdatePayload = {
      version: release.tag_name.replace(/^v/, ''),
      releaseName: release.name || release.tag_name,
      releaseDate: release.published_at || '',
      notes: release.body || '',
      releaseUrl: release.html_url,
      installerUrl: candidate?.url,
      installerSize: candidate?.size
    }
    const available = newerThan(info.version, app.getVersion())
    const sameDownload = !!(available && candidate && downloadedPath && state.info?.version === info.version &&
      await verified(downloadedPath, candidate))
    installer = candidate
    if (!sameDownload) downloadedPath = null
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
  if (state.checking || state.downloading || state.installing || state.downloaded) return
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
    if (!installer || installer.url !== info.installerUrl) throw Error('Проверьте обновления ещё раз')
    const total = installer.size
    await fetchInstaller(path, installer, transferred => {
      const percent = Math.min(99, Math.floor(transferred / total * 100))
      if (percent === state.percent && transferred) return
      state = { ...state, percent }
      emit({ type: 'progress', percent, transferred, total })
    })
    downloadedPath = path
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
  if (!state.downloaded || !installerPath || !installer || state.installing || state.checking) return
  if (process.platform !== 'win32' || !app.isPackaged) return
  state = { ...state, installing: true }
  try {
    // Recheck the file immediately before execution, repairing a damaged cache.
    await fetchInstaller(installerPath, installer, () => {})
    const child = spawn(installerPath, ['/S', '--updated', '--force-run'], {
      detached: true,
      windowsHide: true,
      stdio: 'ignore'
    })
    await new Promise<void>((resolve, reject) => {
      child.once('error', reject)
      child.once('spawn', resolve)
    })
    child.unref()
    app.exit(0)
  } catch (error) {
    downloadedPath = null
    const message = error instanceof Error ? error.message : String(error)
    state = { ...state, downloaded: false, installing: false, percent: 0, error: message }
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
