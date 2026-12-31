import { mkdir, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { downloadFile, pool, sha1File, CancelledError } from '../util/http'
import { getVersionJson, type VersionJson } from './manifest'
import { extractNatives, isVersionInstalled, layoutFor, planInstall } from './paths'
import type { GameLayout, PlannedFile } from './paths'

import { T } from '../util/t'
export interface InstallProgress {
  phase: 'planning' | 'downloading' | 'natives' | 'loader' | 'done' | 'error' | 'cancelled'

  progress: number
  downloadedBytes: number
  totalBytes: number

  file: string

  label?: string
  category: PlannedFile['category'] | 'meta'
  filesDone: number
  filesTotal: number
  speedBytesPerSecond: number
  versionId: string
  error?: string
}

export type ProgressListener = (progress: InstallProgress) => void

interface Job {

  key: string
  versionId: string
  controller: AbortController

  listeners: Set<ProgressListener>

  last: InstallProgress | null
  startedAt: number
}

let currentJob: Job | null = null
let currentRun: Promise<{ layout: GameLayout; versionJson: VersionJson }> | null = null

export const isInstalling = (): boolean => currentJob !== null

export const currentInstall = (): InstallProgress | null => currentJob?.last ?? null

export function cancelInstall(): boolean {
  if (!currentJob) return false
  currentJob.controller.abort()
  return true
}

const EVENTS_PER_SECOND = 8

const MAX_CONSECUTIVE_FAILURES = 40

export type InstallMode = 'install' | 'repair'

const jobKey = (gameDir: string, versionId: string, dataDir?: string, mode: InstallMode = 'install'): string => {
  const root = dataDir?.trim() ? resolve(dataDir) : resolve(gameDir)
  return `${root.toLowerCase()}|${versionId}|${mode}`
}


export async function installVersion(
  gameDir: string,
  versionId: string,
  onProgress: ProgressListener,
  dataDir?: string,
  mode: InstallMode = 'install'
): Promise<{ layout: GameLayout; versionJson: VersionJson }> {
  const key = jobKey(gameDir, versionId, dataDir, mode)

  if (currentJob && currentRun) {
    if (currentJob.key === key) {
      currentJob.listeners.add(onProgress)
      if (currentJob.last) onProgress(currentJob.last)
      return currentRun
    }

    const percent = Math.round((currentJob.last?.progress ?? 0) * 100)
    throw new Error(
      T('Уже загружается Minecraft {versionId} ({percent}%). ', { versionId: currentJob.versionId, percent }) +
        T('Дождись окончания или отмени загрузку - вторая начнётся после.')
    )
  }

  const job: Job = {
    key,
    versionId,
    controller: new AbortController(),
    listeners: new Set([onProgress]),
    last: null,
    startedAt: Date.now()
  }
  currentJob = job

  const run = executeInstall(job, gameDir, versionId, dataDir, mode)
  currentRun = run
  try {
    return await run
  } finally {
    if (currentJob === job) currentJob = null
    if (currentRun === run) currentRun = null
  }
}


async function executeInstall(
  job: Job,
  gameDir: string,
  versionId: string,
  dataDir?: string,
  mode: InstallMode = 'install'
): Promise<{ layout: GameLayout; versionJson: VersionJson }> {
  const controller = job.controller
  const started = Date.now()


  const perFile = new Map<PlannedFile, number>()
  let filesDone = 0
  let filesTotal = 0
  let lastEvent = 0
  let consecutiveFailures = 0

  const sumBytes = (): number => {
    let total = 0
    for (const bytes of perFile.values()) total += bytes
    return total
  }


  const emit = (progress: InstallProgress): void => {
    job.last = progress
    for (const listener of job.listeners) {
      try {
        listener(progress)
      } catch {
      }
    }
  }

  const snapshot = (
    phase: InstallProgress['phase'],
    file: string,
    category: InstallProgress['category'],
    totalBytes: number,
    error?: string,
    force = false
  ): void => {
    const now = Date.now()

    if (!force && now - lastEvent < 1000 / EVENTS_PER_SECOND) return
    lastEvent = now

    const downloadedBytes = Math.min(sumBytes(), totalBytes || sumBytes())
    const seconds = Math.max(0.001, (now - started) / 1000)

    emit({
      phase,
      progress: totalBytes > 0 ? Math.min(1, downloadedBytes / totalBytes) : 0,
      downloadedBytes,
      totalBytes,
      file,
      category,
      filesDone,
      filesTotal,
      speedBytesPerSecond: downloadedBytes / seconds,
      versionId,
      error
    })
  }

  try {
    snapshot('planning', T('Читаем манифест версий…'), 'meta', 0, undefined, true)

    const layout = layoutFor(gameDir, versionId, dataDir)
    await mkdir(layout.versionDir, { recursive: true })



    const storeDir = dataDir?.trim() ? dataDir : gameDir
    const { json: versionJson } = await getVersionJson(storeDir, versionId)



    const metaDest = join(layout.versionDir, `${versionId}.json`)
    await writeFile(metaDest, JSON.stringify(versionJson, null, 2), 'utf8')

    if (mode !== 'repair' && (await isVersionInstalled(layout, versionJson))) {
      snapshot('done', T('Версия уже установлена'), 'meta', 0, undefined, true)
      return { layout, versionJson }
    }

    const plan = await planInstall(layout, versionJson)



    let targets = plan.files
    if (mode === 'repair') {
      snapshot('planning', T('Проверяем файлы…'), 'meta', 0, undefined, true)
      targets = await brokenFiles(plan.files, controller.signal, (done, total) => {
        snapshot('planning', T('Проверено {done} из {total}…', { done, total }), 'meta', 0)
      })
      if (!targets.length) {
        snapshot('done', T('Файлы в порядке - починка не нужна'), 'meta', 0, undefined, true)
        return { layout, versionJson }
      }
    }

    filesTotal = targets.length
    const totalBytes = targets.reduce((sum, f) => sum + (f.size ?? 0), 0)

    snapshot(
      'downloading',
      mode === 'repair' ? T('Повторно загружаем повреждённые файлы…') : T('Скачиваем файлы…'),
      'client',
      totalBytes,
      undefined,
      true
    )


    const ordered = [...targets].sort((a, b) => (b.size ?? 0) - (a.size ?? 0))
    const failed: string[] = []

    await pool(ordered, 6, async (file: PlannedFile): Promise<void> => {
      if (controller.signal.aborted) throw new CancelledError()

      const limit = file.size ?? Number.MAX_SAFE_INTEGER
      perFile.set(file, 0)

      try {
        await downloadFile({
          url: file.url,
          dest: file.dest,
          sha1: file.sha1,
          expectedSize: file.size,
          signal: controller.signal,
          onBytes: (bytes) => {

            perFile.set(file, Math.min(limit, (perFile.get(file) ?? 0) + bytes))
            snapshot('downloading', file.label, file.category, totalBytes)
          }
        })

        perFile.set(file, limit === Number.MAX_SAFE_INTEGER ? 0 : limit)
        filesDone++
        consecutiveFailures = 0
      } catch (err) {
        if (err instanceof CancelledError || controller.signal.aborted) throw err
        perFile.set(file, 0)
        consecutiveFailures++
        if (failed.length < 20) {
          failed.push(`${file.label} - ${err instanceof Error ? err.message : String(err)}`)
        }
        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          const stop = new Error(
            T('Загрузка остановлена: слишком много подряд неудачных файлов. ') +
              T('Похоже, CDN блокирует соединение - включи VPN и повтори.')
          )
          snapshot('error', stop.message, 'asset', totalBytes, stop.message, true)
          throw stop
        }
      }

      snapshot('downloading', file.label, file.category, totalBytes, undefined, true)
    })

    if (failed.length) {
      const message =
        T('Не удалось скачать {length} файлов из {length2}. ', { length: failed.length, length2: targets.length }) +
        T('Обычно это блокировка CDN: попробуй VPN или повтори позже.\n') +
        failed.slice(0, 3).join('\n')
      snapshot('error', message, 'asset', totalBytes, message, true)
      throw new Error(message)
    }


    snapshot('natives', T('Распаковываем нативные библиотеки…'), 'library', totalBytes, undefined, true)
    await extractNatives(layout, plan.nativeJars)

    await writeFile(
      join(layout.versionDir, '.aeterna-install'),
      new Date().toISOString(),
      'utf8'
    )

    snapshot('done', mode === 'repair' ? T('Починено') : T('Готово'), 'meta', totalBytes, undefined, true)
    return { layout, versionJson }
  } catch (err) {
    if (err instanceof CancelledError || controller.signal.aborted) {
      snapshot('cancelled', T('Установка отменена'), 'meta', 0, undefined, true)
      throw err
    }
    const message = err instanceof Error ? err.message : String(err)
    snapshot('error', message, 'meta', 0, message, true)
    throw err
  }
}


async function brokenFiles(
  files: PlannedFile[],
  signal: AbortSignal,
  onChecked?: (done: number, total: number) => void
): Promise<PlannedFile[]> {
  const broken: PlannedFile[] = []
  let done = 0
  const total = files.length

  await pool(files, 8, async (file: PlannedFile): Promise<void> => {
    if (signal.aborted) throw new CancelledError()

    let ok = false
    try {
      const info = await stat(file.dest)
      const sizeOk = !file.size || info.size === file.size
      const hashOk = !file.sha1 || (await sha1File(file.dest)).toLowerCase() === file.sha1.toLowerCase()
      ok = sizeOk && hashOk
    } catch {
      ok = false
    }

    if (!ok) broken.push(file)
    done++
    onChecked?.(done, total)
  })

  return broken
}


export async function installedVersions(gameDir: string): Promise<string[]> {
  const layout = layoutFor(gameDir, 'x')
  const { readdir } = await import('node:fs/promises')
  try {
    const dirs = await readdir(layout.versionsDir, { withFileTypes: true })
    const result: string[] = []
    for (const dir of dirs) {
      if (!dir.isDirectory()) continue
      try {
        const files = await readdir(join(layout.versionsDir, dir.name))
        if (files.some((f) => f.endsWith('.jar'))) result.push(dir.name)
      } catch {
      }
    }
    return result.sort()
  } catch {
    return []
  }
}
