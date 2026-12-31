import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'

const exec = promisify(execFile)

export interface JavaInfo {
  path: string
  version: string
  major: number
  source: 'JAVA_HOME' | 'PATH' | 'scan'
}

const MEMORY_TTL = 10 * 60 * 1000
const DISK_TTL = 6 * 60 * 60 * 1000
const CACHE_FILE = 'java-cache.json'

let cached: { at: number; list: JavaInfo[] } | null = null

function cacheDir(): string {
  const appData = process.env.APPDATA ?? join(process.env.HOME ?? '.', '.config')
  return join(appData, 'Aeterna')
}

async function readDiskCache(): Promise<{ at: number; list: JavaInfo[] } | null> {
  try {
    const raw = await readFile(join(cacheDir(), CACHE_FILE), 'utf8')
    const parsed = JSON.parse(raw) as { at: number; list: JavaInfo[] }
    if (!parsed || typeof parsed.at !== 'number' || !Array.isArray(parsed.list)) return null
    if (Date.now() - parsed.at > DISK_TTL) return null
    return parsed
  } catch {
    return null
  }
}

async function writeDiskCache(list: JavaInfo[]): Promise<void> {
  const payload = JSON.stringify({ at: Date.now(), list })
  await mkdir(cacheDir(), { recursive: true })
  await writeFile(join(cacheDir(), CACHE_FILE), payload, 'utf8')
}

export function invalidateJavaCache(): void {
  cached = null
}

export async function detectJava(force = false): Promise<JavaInfo[]> {
  if (!force) {
    if (cached && Date.now() - cached.at < MEMORY_TTL) return cached.list
    const fromDisk = await readDiskCache()
    if (fromDisk) {
      cached = fromDisk
      return fromDisk.list
    }
  }

  const found = new Map<string, JavaInfo>()
  const binName = process.platform === 'win32' ? 'java.exe' : 'java'

  const add = async (
    javaHome: string | null | undefined,
    source: JavaInfo['source']
  ): Promise<void> => {
    if (!javaHome) return
    const javaBin = join(javaHome, 'bin', binName)
    if (!existsSync(javaBin)) return
    const info = await probe(javaBin)
    if (info && !found.has(javaBin)) found.set(javaBin, { path: javaBin, ...info, source })
  }

  await add(process.env.JAVA_HOME, 'JAVA_HOME')
  await add(process.env.JDK_HOME, 'JAVA_HOME')

  try {
    const info = parseVersion(await versionOf('java'))
    const wherePath = await locateOnPath(binName)
    if (wherePath && info) found.set(wherePath, { path: wherePath, ...info, source: 'PATH' })
  } catch {

  }

  if (process.platform === 'win32') {
    const roots = [
      'C:\\Program Files\\Java',
      'C:\\Program Files\\Eclipse Adoptium',
      'C:\\Program Files\\Microsoft',
      'C:\\Program Files\\Zulu',
      'C:\\Program Files\\BellSoft',
      'C:\\Program Files\\Amazon Corretto',
      process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Programs') : null
    ].filter(Boolean) as string[]

    for (const root of roots) {
      let entries: string[] = []
      try {
        entries = readdirSync(root)
      } catch {
        continue
      }
      for (const entry of entries) await add(join(root, entry), 'scan')
    }
  }

  const list = [...found.values()].sort((a, b) => b.major - a.major)
  cached = { at: Date.now(), list }
  void writeDiskCache(list).catch(() => {

  })
  return list
}

async function versionOf(javaBin: string): Promise<string> {
  try {
    const { stderr, stdout } = await exec(javaBin, ['-version'])
    return `${stderr}${stdout}`
  } catch {
    return ''
  }
}

async function locateOnPath(bin: string): Promise<string | null> {
  if (process.platform === 'win32') {
    try {
      const { stdout } = await exec('where', [bin])
      return stdout.split(/\r?\n/)[0]?.trim() || null
    } catch {
      return null
    }
  }
  try {
    const { stdout } = await exec('which', ['java'])
    return stdout.trim() || null
  } catch {
    return null
  }
}

export async function probe(javaBin: string): Promise<{ version: string; major: number } | null> {
  const parsed = parseVersion(await versionOf(javaBin))
  return parsed ? { version: parsed.version, major: parsed.major } : null
}

function parseVersion(text: string): { version: string; major: number } | null {
  const match = /version "([\d._]+)"/.exec(text)
  if (!match) return null
  const version = match[1]
  const parts = version.split(/[._-]/)
  let major = Number(parts[0])
  if (Number.isNaN(major)) major = 0

  if (major === 1 && parts[1]) major = Number(parts[1])
  return { version, major: Number.isNaN(major) ? 0 : major }
}


export function pickJava(all: JavaInfo[], requiredMajor: number | null): JavaInfo | null {
  if (all.length === 0) return null
  if (!requiredMajor) return all[0]

  const exact = all.find((j) => j.major === requiredMajor)
  if (exact) return exact

  const newer = all.find((j) => j.major > requiredMajor)
  return newer ?? all[all.length - 1]
}


export const javaMatches = (info: JavaInfo | null, requiredMajor: number | null): boolean => {
  if (!info || !requiredMajor) return true
  return info.major === requiredMajor
}
