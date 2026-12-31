import { app } from 'electron'
import { autoUpdater, type UpdateInfo } from 'electron-updater'
import type { UpdateEvent, UpdatePayload, UpdateState } from '../../shared/update'

import { T } from './util/t'
export type { UpdateEvent, UpdatePayload, UpdateState }

type Listener = (event: UpdateEvent) => void
const listeners = new Set<Listener>()

let state: UpdateState = {
  checking: false,
  downloading: false,
  downloaded: false,
  percent: 0,
  info: null,
  error: null
}

let configured = false

function notesOf(info: UpdateInfo): string {
  const notes = info.releaseNotes
  if (!notes) return ''
  if (typeof notes === 'string') return notes.trim()

  return notes
    .map((n) => `### ${n.version}\n${n.note ?? ''}`.trim())
    .join('\n\n')
    .trim()
}

function payloadOf(info: UpdateInfo): UpdatePayload {
  return {
    version: info.version ?? '',
    releaseName: info.releaseName || info.version || '',
    releaseDate: info.releaseDate || '',
    notes: notesOf(info)
  }
}

function emit(event: UpdateEvent): void {
  for (const listener of listeners) {
    try {
      listener(event)
    } catch {
    }
  }
}

function setState(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch }
}


export function setupUpdater(): void {
  if (configured) return
  configured = true


  autoUpdater.autoInstallOnAppQuit = false

  autoUpdater.autoDownload = false

  autoUpdater.logger = null

  autoUpdater.on('checking-for-update', () => {
    setState({ checking: true, error: null })
    emit({ type: 'checking' })
  })

  autoUpdater.on('update-available', (info) => {
    const payload = payloadOf(info)
    setState({ checking: false, downloading: false, downloaded: false, percent: 0, info: payload })
    emit({ type: 'available', info: payload })
  })

  autoUpdater.on('update-not-available', () => {
    setState({ checking: false, downloading: false, downloaded: false, percent: 0, info: null })
    emit({ type: 'not-available' })
  })

  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.max(0, Math.min(100, Math.round(progress.percent)))
    setState({ downloading: true, percent })
    emit({
      type: 'progress',
      percent,
      transferred: progress.transferred,
      total: progress.total
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    const payload = payloadOf(info)
    setState({ checking: false, downloading: false, downloaded: true, percent: 100, info: payload })
    emit({ type: 'downloaded', info: payload })
  })

  autoUpdater.on('error', (err) => {
    const message = explainError(err)
    setState({ checking: false, downloading: false, error: message })
    emit({ type: 'error', message })
  })
}


function explainError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)

  const status = /\b(4\d\d|5\d\d)\b/.exec(raw)
  const code = raw.match(/"error":\s*"([^"]+)"/)?.[1]
  const name = raw.match(/HttpError:\s*(\d+)/)?.[1]

  if (status || name) {
    const n = name ?? status?.[1] ?? '?'
    if (n === '404') {
      return T('Сервер обновлений не отдал релиз (404). Если репозиторий приватный, нужна авторизация - иначе сделайте репозиторий публичным.')
    }
    if (n === '401' || n === '403') {
      return T('Нет доступа к релизам. Для приватного репозитория нужен токен с правом repo.')
    }
    if (n === '403' || n === '429') {
      return T('GitHub временно не отвечает на запрос обновлений. Попробуй позже.')
    }
    return T('Не удалось проверить обновления: GitHub вернул {n}.', { n })
  }

  if (code) {
    return T('Не удалось проверить обновления: {code}', { code })
  }

  return raw.length > 220 ? `${raw.slice(0, 220)}…` : raw
}


export async function checkForUpdates(): Promise<void> {
  if (!app.isPackaged) {
    const message =
      T('Проверка обновлений работает только в собранном приложении: в режиме разработки сервера обновлений нет.')
    setState({ checking: false, error: message })
    emit({ type: 'unsupported', message })
    return
  }

  try {
    await autoUpdater.checkForUpdates()
  } catch (err) {
    const message = explainError(err)
    setState({ checking: false, error: message })
    emit({ type: 'error', message })
  }
}


export async function downloadUpdate(): Promise<void> {
  if (!app.isPackaged) {
    emit({
      type: 'unsupported',
      message: T('Скачивание обновлений работает только в собранном приложении.')
    })
    return
  }
  try {
    setState({ downloading: true, percent: 0, error: null })
    await autoUpdater.downloadUpdate()
  } catch (err) {
    const message = explainError(err)
    setState({ downloading: false, error: message })
    emit({ type: 'error', message })
  }
}


export function installUpdate(): void {
  if (!app.isPackaged) {
    emit({
      type: 'unsupported',
      message: T('Установка обновлений работает только в собранном приложении.')
    })
    return
  }

  setImmediate(() => autoUpdater.quitAndInstall())
}


export function updaterState(): UpdateState {
  return state
}


export function onUpdateEvent(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
