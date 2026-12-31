import { app } from 'electron'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export interface AppConfig {

  lastVersion: string

  discordEnabled: boolean


  language: 'ru' | 'en'

  autoUpdate: boolean
}

const DEFAULTS: AppConfig = {
  lastVersion: '',
  discordEnabled: true,
  language: 'ru',
  autoUpdate: true
}

let cache: AppConfig | null = null

const filePath = (): string => join(app.getPath('userData'), 'config.json')

export async function loadConfig(): Promise<AppConfig> {
  if (cache) return cache
  try {
    const raw = await readFile(filePath(), 'utf8')

    const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw
    cache = { ...DEFAULTS, ...(JSON.parse(text) as Partial<AppConfig>) }
  } catch {
    cache = { ...DEFAULTS }
  }
  return cache
}

export async function saveConfig(patch: Partial<AppConfig>): Promise<AppConfig> {
  const current = await loadConfig()
  cache = { ...current, ...patch }
  const dest = filePath()
  const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`
  await mkdir(app.getPath('userData'), { recursive: true })
  await writeFile(tmp, JSON.stringify(cache, null, 2), 'utf8')
  await import('node:fs/promises').then(({ rename }) => rename(tmp, dest))
  return cache
}

export const isValidClientId = (id: string): boolean => /^[0-9a-f-]{8,64}$/i.test(id.trim())