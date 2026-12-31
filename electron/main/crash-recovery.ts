import { app } from 'electron'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'

export interface CrashReport {
  id: string
  occurredAt: string
  source: 'main' | 'renderer'
  message: string
  stack: string
  details: string
}

const REPORT_FILE = 'last-crash-report.json'
const RESTART_GUARD_FILE = 'crash-restart-guard.json'
const RESTART_WINDOW_MS = 60_000
const MAX_RESTARTS_IN_WINDOW = 2

let handlingCrash = false

function userFile(name: string): string {
  return join(app.getPath('userData'), name)
}

function redact(value: unknown, limit = 12_000): string {
  return String(value ?? '')
    .replace(/(--accessToken\s+)\S+/gi, '$1***')
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer ***')
    .replace(/\bsk_[A-Za-z0-9._-]{8,}/g, 'sk_***')
    .replace(/((?:access[_-]?token|refresh[_-]?token|client[_-]?secret)["'\s:=]+)[^\s,"']+/gi, '$1***')
    .replace(/\b[a-z]:[\\/]+users[\\/]+[^\\/\r\n]+/gi, '~')
    .replace(/\/(?:home|Users)\/[^/\r\n]+/g, '~')
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '***@***')
    .slice(0, limit)
}

export function recordCrashReport(input: {
  source: CrashReport['source']
  message: unknown
  stack?: unknown
  details?: unknown
}): void {
  try {
    const report: CrashReport = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      occurredAt: new Date().toISOString(),
      source: input.source,
      message: redact(input.message, 2_000) || 'Неизвестная ошибка',
      stack: redact(input.stack, 10_000),
      details: redact(input.details, 4_000)
    }
    const directory = app.getPath('userData')
    mkdirSync(directory, { recursive: true })
    writeFileSync(userFile(REPORT_FILE), JSON.stringify(report, null, 2), {
      encoding: 'utf8',
      mode: 0o600
    })
  } catch (error) {
    console.error('[Aeterna] Не удалось сохранить отчёт о сбое:', error)
  }
}


export function hasCrashReport(): boolean {
  try {
    return existsSync(userFile(REPORT_FILE))
  } catch {
    return false
  }
}

export function consumeCrashReport(): CrashReport | null {
  const path = userFile(REPORT_FILE)
  try {
    if (!existsSync(path)) return null
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<CrashReport>
    unlinkSync(path)
    if (
      typeof parsed.message !== 'string' ||
      (parsed.source !== 'main' && parsed.source !== 'renderer')
    ) {
      return null
    }
    return {
      id: typeof parsed.id === 'string' ? parsed.id : `${Date.now()}`,
      occurredAt: typeof parsed.occurredAt === 'string' ? parsed.occurredAt : new Date().toISOString(),
      source: parsed.source,
      message: redact(parsed.message, 2_000),
      stack: redact(parsed.stack, 10_000),
      details: redact(parsed.details, 4_000)
    }
  } catch {
    try {
      unlinkSync(path)
    } catch {
    }
    return null
  }
}

export function clearCrashReport(): void {
  try {
    unlinkSync(userFile(REPORT_FILE))
  } catch {
  }
}

function nextRestartCount(): number {
  const path = userFile(RESTART_GUARD_FILE)
  const now = Date.now()
  try {
    const previous = JSON.parse(readFileSync(path, 'utf8')) as { at?: number; count?: number }
    const count = typeof previous.at === 'number' && now - previous.at < RESTART_WINDOW_MS
      ? (Number(previous.count) || 0) + 1
      : 1
    writeFileSync(path, JSON.stringify({ at: now, count }), { encoding: 'utf8', mode: 0o600 })
    return count
  } catch {
    try {
      mkdirSync(app.getPath('userData'), { recursive: true })
      writeFileSync(path, JSON.stringify({ at: now, count: 1 }), {
        encoding: 'utf8',
        mode: 0o600
      })
    } catch {
    }
    return 1
  }
}

export function clearCrashRestartGuard(): void {
  try {
    unlinkSync(userFile(RESTART_GUARD_FILE))
  } catch {
  }
}

export function restartAfterMainCrash(
  error: unknown,
  details = '',
  source: CrashReport['source'] = 'main'
): void {
  if (handlingCrash) return
  handlingCrash = true

  const err = error instanceof Error ? error : new Error(String(error))
  recordCrashReport({
    source,
    message: err.message,
    stack: err.stack,
    details
  })

  const restartCount = nextRestartCount()
  console.error('[Aeterna] Критическая ошибка главного процесса:', err)



  const supervised = process.argv.includes('--aeterna-supervised')
  if (!supervised && restartCount <= MAX_RESTARTS_IN_WINDOW) {
    app.relaunch()
  } else {
    if (restartCount > MAX_RESTARTS_IN_WINDOW) {
      console.error('[Aeterna] Автоперезапуск остановлен: слишком много сбоев подряд.')
    }
  }
  app.exit(1)
}

export function registerMainCrashRecovery(): void {
  process.on('uncaughtException', (error) => restartAfterMainCrash(error, 'uncaughtException'))
  process.on('unhandledRejection', (reason) =>
    restartAfterMainCrash(reason, 'unhandledRejection')
  )
}
