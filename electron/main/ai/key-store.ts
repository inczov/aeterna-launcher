import { app, safeStorage } from 'electron'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const KEY_FILE = 'pollinations-api-key.bin'

export interface AiKeyStatus {
  configured: boolean
  secureStorageAvailable: boolean
}

function keyPath(): string {
  return join(app.getPath('userData'), KEY_FILE)
}

export async function getAiKeyStatus(): Promise<AiKeyStatus> {
  const secureStorageAvailable = safeStorage.isEncryptionAvailable()
  const configured = secureStorageAvailable && Boolean(await loadAiApiKey())
  return { configured, secureStorageAvailable }
}

export async function loadAiApiKey(): Promise<string | null> {
  if (!safeStorage.isEncryptionAvailable()) return null
  try {
    const encrypted = await readFile(keyPath())
    const key = safeStorage.decryptString(encrypted).trim()
    return key.startsWith('sk_') ? key : null
  } catch {
    return null
  }
}

export async function saveAiApiKey(rawKey: string): Promise<AiKeyStatus> {
  const key = String(rawKey ?? '').trim()
  if (!key || key.length > 1024 || !/^sk_[A-Za-z0-9._-]{8,1019}$/.test(key)) {
    throw new Error('Проверь API-ключ: он должен начинаться с sk_.')
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Защищённое хранилище недоступно в этой системе. Настрой системное хранилище паролей и попробуй снова.')
  }

  await mkdir(app.getPath('userData'), { recursive: true })
  const encrypted = safeStorage.encryptString(key)
  await writeFile(keyPath(), encrypted, { mode: 0o600 })
  return getAiKeyStatus()
}

export async function clearAiApiKey(): Promise<AiKeyStatus> {
  try {
    await unlink(keyPath())
  } catch {
  }
  return getAiKeyStatus()
}
