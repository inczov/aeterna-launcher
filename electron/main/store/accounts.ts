import { app, safeStorage } from 'electron'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isValidNick, offlineUuid } from '../util/offline'

import { T } from '../util/t'
export { offlineUuid }

export interface StoredAccount {
  id: string

  username: string

  uuid: string

  offline: boolean

  mcToken: string

  mcTokenExpires: number

  refreshToken: string
  addedAt: number
  lastUsedAt: number
  favourite: boolean

  skin?: string
  skinUrl?: string

  profileMetadata?: ProfileMetadata

  profileFetchedAt?: number
}

export interface ProfileSkin {
  id: string
  state: string
  url: string

  variant?: string
}

export interface ProfileCape {
  id: string
  state: string
  url: string
  alias?: string
}

export interface ProfileMetadata {
  skins: ProfileSkin[]
  capes: ProfileCape[]
}

interface StoreFile {
  version: 1
  accounts: StoredAccount[]
  activeId: string | null
}

let cache: StoreFile | null = null

const filePath = (): string => join(app.getPath('userData'), 'accounts.dat')

const ENCRYPTED_MAGIC = 'AETNA1'
const PLAIN_MAGIC = 'AETNA0'

function hasSecrets(data: StoreFile): boolean {
  return data.accounts.some(
    (a) => !a.offline && (Boolean(a.refreshToken) || (Boolean(a.mcToken) && a.mcToken !== '0'))
  )
}

function serialize(data: StoreFile): Buffer {
  const json = JSON.stringify(data)
  if (safeStorage.isEncryptionAvailable()) {
    return Buffer.concat([Buffer.from(ENCRYPTED_MAGIC), safeStorage.encryptString(json)])
  }

  if (hasSecrets(data)) {
    throw new Error(T('Хранилище аккаунтов недоступно: в системе нет средства шифрования'))
  }
  return Buffer.concat([Buffer.from(PLAIN_MAGIC), Buffer.from(json, 'utf8')])
}

function deserialize(buf: Buffer): StoreFile | null {
  try {
    const magic = buf.subarray(0, ENCRYPTED_MAGIC.length).toString()
    const body = buf.subarray(ENCRYPTED_MAGIC.length)

    if (magic === ENCRYPTED_MAGIC) {

      if (!safeStorage.isEncryptionAvailable()) return null
      return JSON.parse(safeStorage.decryptString(body)) as StoreFile
    }
    if (magic === PLAIN_MAGIC) {
      const data = JSON.parse(body.toString('utf8')) as StoreFile
      return hasSecrets(data) ? null : data
    }

    if (safeStorage.isEncryptionAvailable()) {
      try {
        return JSON.parse(safeStorage.decryptString(buf)) as StoreFile
      } catch {

      }
    }
    const legacy = JSON.parse(buf.toString('utf8')) as StoreFile
    return hasSecrets(legacy) ? null : legacy
  } catch {
    return null
  }
}

const empty: StoreFile = { version: 1, accounts: [], activeId: null }

export async function loadAccounts(): Promise<StoreFile> {
  if (cache) return cache
  try {
    const buf = await readFile(filePath())
    cache = deserialize(buf) ?? { ...empty }
  } catch {
    cache = { ...empty }
  }
  return cache
}

export async function saveAccounts(data: StoreFile): Promise<void> {
  cache = data
  await mkdir(app.getPath('userData'), { recursive: true })
  const dest = filePath()
  const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, serialize(data))
  await rename(tmp, dest)
}

export async function upsertAccount(account: StoredAccount): Promise<StoreFile> {
  const data = await loadAccounts()
  const exists = data.accounts.some((a) => a.id === account.id)
  data.accounts = exists
    ? data.accounts.map((a) => (a.id === account.id ? account : a))
    : [...data.accounts, account]
  if (!data.activeId) data.activeId = account.id
  await saveAccounts(data)
  return data
}

export async function removeAccount(id: string): Promise<StoreFile> {
  const data = await loadAccounts()
  data.accounts = data.accounts.filter((a) => a.id !== id)
  if (data.activeId === id) data.activeId = data.accounts[0]?.id ?? null
  await saveAccounts(data)
  return data
}

export async function setActiveAccount(id: string | null): Promise<StoreFile> {
  const data = await loadAccounts()
  data.activeId = id
  await saveAccounts(data)
  return data
}

export async function touchAccount(id: string): Promise<void> {
  const data = await loadAccounts()
  const found = data.accounts.find((a) => a.id === id)
  if (found) {
    found.lastUsedAt = Date.now()
    await saveAccounts(data)
  }
}

export async function toggleFavourite(id: string): Promise<StoreFile> {
  const data = await loadAccounts()
  const found = data.accounts.find((a) => a.id === id)
  if (found) {
    found.favourite = !found.favourite
    await saveAccounts(data)
  }
  return data
}

export const isEncrypted = (): boolean => safeStorage.isEncryptionAvailable()

export async function createOfflineAccount(
  username: string,
  favourite = false
): Promise<StoredAccount> {
  const name = username.trim()
  if (!isValidNick(name)) {
    throw new Error(T('Ник должен быть 3-16 символов: латиница, цифры и подчёркивание'))
  }

  const data = await loadAccounts()
  const existing = data.accounts.find((a) => a.offline && a.username === name)
  if (existing) return existing

  const account: StoredAccount = {
    id: `offline-${name.toLowerCase()}`,
    username: name,
    uuid: offlineUuid(name),
    offline: true,
    mcToken: '0',
    mcTokenExpires: Number.MAX_SAFE_INTEGER,
    refreshToken: '',
    addedAt: Date.now(),
    lastUsedAt: Date.now(),
    favourite
  }

  data.accounts.push(account)
  if (!data.activeId) data.activeId = account.id
  await saveAccounts(data)
  return account
}