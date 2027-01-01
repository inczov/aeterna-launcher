import { spawn, type ChildProcess } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { resolveArguments, substitute, type VersionJson } from './manifest'
import { extractNatives, layoutFor, planLibraries, clientJarName } from './paths'
import { detectJava, pickJava, probe, type JavaInfo } from './java'
import type { StoredAccount } from '../store/accounts'
import { ensureAeternaServer, startServerWatcher, stopServerWatcher } from './servers'

import { T } from '../util/t'
export interface LaunchOptions {
  gameDir: string
  versionId: string

  dataDir?: string
  account: StoredAccount

  ram: number
  javaPath?: string
  fullscreen?: boolean
  width?: number
  height?: number
  versionType?: string
  showConsole?: boolean
  extraArgs?: string[]
}

export interface LaunchResult {
  pid: number
  javaPath: string
  javaVersion: string
  mainClass: string
  classpathSize: number
  requiredJava: number | null
  warning?: string
}

export type LogListener = (line: { level: 'INFO' | 'WARN' | 'ERROR'; text: string }) => void

let process_: ChildProcess | null = null
let stopping_ = false

export const isRunning = (): boolean => process_ !== null && !process_.killed && !stopping_

export function stopGame(): boolean {
  const child = process_
  if (!child) return false
  stopping_ = true
  if (process.platform === 'win32' && child.pid) {
    const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    killer.on('error', () => child.kill())
  } else {
    child.kill()
  }
  return true
}

export async function launchGame(
  versionJson: VersionJson,
  options: LaunchOptions,
  onLog: LogListener,
  onExit: (code: number | null) => void
): Promise<LaunchResult> {
  if (isRunning()) throw new Error(T('Игра уже запущена'))

  const layout = layoutFor(options.gameDir, options.versionId, options.dataDir)
  await mkdir(layout.gameDir, { recursive: true })

  await ensureAeternaServer(layout.gameDir)

  const requiredJava = versionJson.javaVersion?.majorVersion ?? null
  const libs = planLibraries(versionJson)

  const [detected] = await Promise.all([
    detectJava(),
    extractNatives(
      layout,
      libs
        .filter((l) => l.natives)
        .map((l) => ({ path: join(layout.librariesDir, l.natives!.path), exclude: l.exclude }))
    )
  ])

  let javaInfo: JavaInfo | null
  if (options.javaPath) {
    const known = detected.find((j) => j.path === options.javaPath)
    const info = known ?? await probe(options.javaPath)
    if (!info) throw new Error(T('Не удалось запустить выбранную Java'))
    javaInfo = { ...info, path: options.javaPath, source: known?.source ?? 'scan' }
  } else {
    javaInfo = pickJava(detected, requiredJava) || (detected[0] ?? null)
  }

  if (!javaInfo) {
    throw new Error(T('Java не найдена. Укажи путь к JDK в настройках → Запуск.'))
  }

  const classpathParts: string[] = []
  for (const lib of libs) {
    if (lib.artifact) classpathParts.push(join(layout.librariesDir, lib.artifact.path))
  }
  classpathParts.push(layout.nativesDir)

  classpathParts.push(join(layout.versionDir, clientJarName(versionJson)))
  const classpath = classpathParts.join(delimiter)

  const offline = options.account.offline === true
  const replacements: Record<string, string> = {
    '${natives_directory}': layout.nativesDir,
    '${launcher_name}': 'Aeterna',
    '${launcher_version}': '0.1.0',
    '${classpath}': classpath,
    '${classpath_separator}': delimiter,
    '${library_directory}': layout.librariesDir,
    '${version_name}': options.versionId,
    '${game_directory}': layout.gameDir,
    '${assets_root}': layout.assetsDir,
    '${game_assets}': join(layout.gameDir, 'assets'),
    '${assets_index_name}': versionJson.assetIndex.id,
    '${auth_player_name}': options.account.username,
    '${version_type}': options.versionType ?? versionJson.type,
    '${user_type}': offline ? 'legacy' : 'mojang',
    '${auth_uuid}': options.account.uuid,
    '${auth_access_token}': offline ? '0' : options.account.mcToken,
    '${access_token}': offline ? '0' : options.account.mcToken,
    '${clientid}': '',
    '${auth_xuid}': '',
    '${user_properties}': '{}',
    '${auth_session}': offline
      ? `token:0:${options.account.uuid}`
      : `token:${options.account.mcToken}:${options.account.uuid}`
  }

  const jvmFromVersion = resolveArguments(versionJson.arguments?.jvm, replacements)

  const jvmArgs = [
    `-Xms512M`,
    `-Xmx${Math.max(512, options.ram)}M`,
    `-Djava.library.path=${layout.nativesDir}`,
    ...jvmFromVersion,
    '-cp',
    classpath
  ]

  const gameArgs = versionJson.minecraftArguments
    ? versionJson.minecraftArguments.split(' ').filter(Boolean).map((a) => substitute(a, replacements))
    : resolveArguments(versionJson.arguments?.game, replacements)

  const extra: string[] = []
  if (options.fullscreen) extra.push('--fullscreen')
  else if (options.width && options.height) extra.push('--width', String(options.width), '--height', String(options.height))
  if (options.extraArgs?.length) extra.push(...options.extraArgs)

  const mainClass = versionJson.mainClass || 'net.minecraft.client.main.Main'

  const child = spawn(javaInfo.path, [...jvmArgs, mainClass, ...gameArgs, ...extra], {
    cwd: layout.gameDir,
    windowsHide: !options.showConsole,
    stdio: options.showConsole ? 'inherit' : ['ignore', 'pipe', 'pipe']
  })

  process_ = child
  startServerWatcher(layout.gameDir)

  const emit = (chunk: Buffer | string, stream: 'stdout' | 'stderr'): void => {
    const text = String(chunk)
    for (const line of text.split(/\r?\n/)) {
      const clean = line.trim()
      if (!clean) continue

      let level: 'INFO' | 'WARN' | 'ERROR' = 'INFO'
      if (/error|exception|fatal|crash/i.test(clean)) level = 'ERROR'
      else if (/warn|fail|deprecated/i.test(clean)) level = 'WARN'
      if (stream === 'stderr' && level === 'INFO') level = 'WARN'
      onLog({ level, text: clean })
    }
  }

  if (!options.showConsole) {
    child.stdout?.on('data', (c: Buffer) => emit(c, 'stdout'))
    child.stderr?.on('data', (c: Buffer) => emit(c, 'stderr'))
  }

  child.on('error', (err) => {
    if (process_ !== child) return
    stopServerWatcher()
    onLog({ level: 'ERROR', text: T('Не удалось запустить: {message}', { message: err.message }) })
    process_ = null
    stopping_ = false
    onExit(null)
  })

  child.on('close', (code) => {
    if (process_ !== child) return
    stopServerWatcher()

    void ensureAeternaServer(layout.gameDir).catch(() => undefined)
    process_ = null
    stopping_ = false
    onLog({
      level: code === 0 ? 'INFO' : 'WARN',
      text: code === 0 ? T('Игра закрыта') : T('Игра завершилась с кодом {code}', { code })
    })
    onExit(code)
  })

  return {
    pid: child.pid ?? -1,
    javaPath: javaInfo.path,
    javaVersion: javaInfo.version,
    mainClass,
    classpathSize: classpathParts.length,
    requiredJava,
    warning:
      requiredJava && javaInfo.major !== requiredJava
        ? T('Для Minecraft {versionId} нужна Java {requiredJava}, выбрана {major}', { versionId: options.versionId, requiredJava, major: javaInfo.major })
        : undefined
  }
}
