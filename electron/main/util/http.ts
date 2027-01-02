import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { T } from './t'
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string
  ) {
    super(`HTTP ${status} - ${url}`)
    this.name = 'HttpError'
  }
}

export class CancelledError extends Error {
  constructor() {
    super(T('Операция отменена'))
    this.name = 'CancelledError'
  }
}

const RETRIES = 6


const ASSET_MIRROR = 'https://bmclapi2.bangbang93.com/assets'
const LIBRARY_MIRROR = 'https://bmclapi2.bangbang93.com/maven'

function candidateUrls(url: string): string[] {
  const urls = [url]
  try {
    const parsed = new URL(url)
    if (parsed.hostname === 'resources.download.minecraft.net') {
      urls.push(`${ASSET_MIRROR}${parsed.pathname}`)
    } else if (parsed.hostname === 'libraries.minecraft.net') {
      urls.push(`${LIBRARY_MIRROR}${parsed.pathname}`)
    }
  } catch {
  }
  return urls
}


const STALL_TIMEOUT_MS = 30_000


const FETCH_TIMEOUT_MS = 30_000


function withTimeout(ms: number, signal?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const controller = new AbortController()
  const onAbort = (): void => controller.abort()
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(onAbort, ms)
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  }
}


export async function fetchJson<T>(
  url: string,
  signal?: AbortSignal,
  headers?: Record<string, string>
): Promise<T> {
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    const limit = withTimeout(FETCH_TIMEOUT_MS, signal)
    try {
      const res = await fetch(url, {
        signal: limit.signal,
        headers: { 'user-agent': 'Aeterna/0.1', ...headers }
      })
      if (!res.ok) throw new HttpError(res.status, url)
      return (await res.json()) as T
    } catch (err) {
      if (signal?.aborted) throw new CancelledError()
      const isLast = attempt === RETRIES

      if (err instanceof HttpError && err.status < 500 && err.status !== 429) throw err
      if (isLast) throw err
      await sleep(600 * attempt)
    } finally {
      limit.done()
    }
  }
  throw new Error('unreachable')
}

export async function fetchJsonPost<T>(
  url: string,
  body: unknown,
  signal?: AbortSignal
): Promise<T> {
  const limit = withTimeout(FETCH_TIMEOUT_MS, signal)
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: limit.signal,
      headers: { 'content-type': 'application/json', 'user-agent': 'Aeterna/0.1' },
      body: JSON.stringify(body)
    })
    if (!res.ok) throw new HttpError(res.status, url)
    return (await res.json()) as T
  } finally {
    limit.done()
  }
}

export function fileDigest(path: string, algorithm: string): Promise<Buffer> {
  return new Promise((resolveHash, reject) => {
    const hash = createHash(algorithm)
    const stream = createReadStream(path)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolveHash(hash.digest()))
  })
}

export function sha1File(path: string): Promise<string> {
  return fileDigest(path, 'sha1').then((digest) => digest.toString('hex'))
}

export interface DownloadOptions {
  url: string
  dest: string

  sha1?: string
  sha512?: string
  expectedSize?: number
  onBytes?: (bytes: number) => void
  signal?: AbortSignal
}


export async function isValid(
  path: string,
  sha1?: string,
  expectedSize?: number,
  sha512?: string
): Promise<boolean> {
  try {
    const info = await stat(path)
    if (info.size === 0) return false
    if (expectedSize !== undefined && expectedSize > 0 && info.size !== expectedSize) return false
    if (sha512) {
      const digest = await fileDigest(path, 'sha512')
      return digest.toString('base64') === sha512.trim()
    }
    if (sha1) return (await sha1File(path)).toLowerCase() === sha1.toLowerCase()
    return true
  } catch {
    return false
  }
}


export async function downloadFile(opts: DownloadOptions): Promise<number> {
  const { url, dest, sha1, sha512, expectedSize, onBytes, signal } = opts
  const urls = candidateUrls(url)

  if (await isValid(dest, sha1, expectedSize, sha512)) {
    onBytes?.(expectedSize ?? 0)
    return expectedSize ?? 0
  }

  await mkdir(dirname(dest), { recursive: true })

  const tmp = `${dest}.part.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}`
  let lastError: unknown

  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    if (signal?.aborted) throw new CancelledError()



    const targetUrl = urls[(attempt - 1) % urls.length]




    const attemptController = new AbortController()
    const abortAttempt = (): void => attemptController.abort()
    signal?.addEventListener('abort', abortAttempt, { once: true })
    let stallTimer: ReturnType<typeof setTimeout> | undefined
    const armStallTimer = (): void => {
      if (stallTimer) clearTimeout(stallTimer)
      stallTimer = setTimeout(abortAttempt, STALL_TIMEOUT_MS)
    }

    try {
      armStallTimer()
      if (signal?.aborted) abortAttempt()



      const res = await fetch(targetUrl, {
        signal: attemptController.signal,
        headers: { 'user-agent': 'Aeterna/0.1', 'accept-encoding': 'identity' },
        cache: 'no-store'
      })
      if (!res.ok || !res.body) throw new HttpError(res.status, targetUrl)

      const file = createWriteStream(tmp)
      let written = 0

      const source = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0])
      source.on('data', (chunk: Buffer) => {
        written += chunk.length
        armStallTimer()
        onBytes?.(chunk.length)
      })

      await pipeline(source, file)

      if (written === 0) {
        throw new Error(T('Сервер вернул пустой ответ: {targetUrl}', { targetUrl }))
      }

      if (expectedSize !== undefined && expectedSize > 0 && written !== expectedSize) {
        lastError = new Error(
          T('Несовпадение размера файла {v}: ожидалось {expected}, получено {actual}', {
            v: basename(dest), expected: expectedSize, actual: written
          })
        )
        await rm(tmp, { force: true }).catch(() => {})
        continue
      }

      if (sha512) {
        const actual = (await fileDigest(tmp, 'sha512')).toString('base64')
        if (actual !== sha512.trim()) {
          lastError = new Error(
            T('Несовпадение SHA-512 для файла {v}\n', { v: basename(dest) }) +
              T('  ожидалось: {sha512}\n', { sha512 }) +
              T('  получено:  {actual}\n', { actual }) +
              T('  ссылка:    {targetUrl}', { targetUrl })
          )
          await rm(tmp, { force: true }).catch(() => {})
          continue
        }
      } else if (sha1) {
        const actual = (await sha1File(tmp)).toLowerCase()
        if (actual !== sha1.toLowerCase()) {
          lastError = new Error(
            T('Несовпадение SHA-1 для файла {v}\n', { v: basename(dest) }) +
              T('  ожидалось: {sha1}\n', { sha1 }) +
              T('  получено:  {actual}\n', { actual }) +
              T('  ссылка:    {targetUrl}', { targetUrl })
          )

          await rm(tmp, { force: true }).catch(() => {})
          continue
        }
      }

      await rename(tmp, dest)
      return written
    } catch (err) {
      lastError = err
      await rm(tmp, { force: true }).catch(() => {})
      if (err instanceof HttpError && (err.status === 404 || err.status === 410)) {
        throw err
      }
      if (signal?.aborted) throw new CancelledError()
      if (attempt === RETRIES) break
      await sleep(800 * attempt)
    } finally {
      if (stallTimer) clearTimeout(stallTimer)
      signal?.removeEventListener('abort', abortAttempt)
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}


export async function pool<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      await worker(items[index], index)
    }
  })
  await Promise.all(runners)
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolveSleep) => setTimeout(resolveSleep, ms))

export const readJsonSafe = async <T>(path: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T
  } catch {
    return null
  }
}

export const joinPath = (...parts: string[]): string => join(...parts)