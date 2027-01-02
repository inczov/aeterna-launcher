import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { get, type RequestOptions } from 'node:https'
import type { IncomingMessage } from 'node:http'
import { dirname } from 'node:path'
import { pipeline } from 'node:stream/promises'

export type InstallerInfo = { url: string; size: number; digest: string }

export async function verified(path: string, expected: InstallerInfo): Promise<boolean> {
  try {
    if ((await stat(path)).size !== expected.size) return false
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(path)) hash.update(chunk)
    return 'sha256:' + hash.digest('hex') === expected.digest
  } catch {
    return false
  }
}

async function openStream(url: string, signal: AbortSignal, redirects = 5): Promise<IncomingMessage> {
  const target = new URL(url)
  if (target.protocol !== 'https:' || redirects < 0) throw Error('Неверная ссылка на обновление')
  const options: RequestOptions = {
    signal, headers: { 'User-Agent': 'Aeterna-Launcher', 'Accept-Encoding': 'identity', 'Cache-Control': 'no-cache' }
  }
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    const req = get(target, options, resolve)
    req.on('error', reject)
    req.setTimeout(30000, () => req.destroy(Error('Загрузка остановилась')))
  })
  const code = response.statusCode ?? 0
  if (code === 200) return response
  response.destroy()
  if (code >= 300 && code < 400 && response.headers.location) {
    return openStream(new URL(response.headers.location, target).href, signal, redirects - 1)
  }
  throw Error('GitHub HTTP ' + code)
}

export async function fetchInstaller(path: string, expected: InstallerInfo, progress: (bytes: number) => void): Promise<void> {
  if (!/^sha256:[a-f0-9]{64}$/.test(expected.digest) || !(expected.size > 0)) {
    throw Error('GitHub не передал контрольную сумму установщика. Повторите проверку позже.')
  }
  if (await verified(path, expected)) return
  await mkdir(dirname(path), {recursive: true})
  for (let attempt = 1; attempt <= 3; attempt++) {
    const tmp = path + '.' + randomUUID() + '.part'
    try {
      progress(0)
      const stream = await openStream(expected.url, AbortSignal.timeout(900000))
      let bytes = 0
      stream.on('data', chunk => {
        bytes += chunk.length
        if (bytes > expected.size) stream.destroy(Error('Превышен размер обновления'))
        else progress(bytes)
      })
      await pipeline(stream, createWriteStream(tmp, {flags:'wx'}))
      if (!(await verified(tmp, expected))) throw Error('Не совпадает размер или SHA-256 обновления')
      await rename(tmp, path)
      return
    } catch (error) {
      if (attempt === 3) throw error
      await new Promise(resolve => setTimeout(resolve, 750 * attempt))
    } finally {
      await rm(tmp, { force: true }).catch(() => {})
    }
  }
}
