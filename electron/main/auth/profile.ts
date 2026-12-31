import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import {
  loadAccounts,
  upsertAccount,
  type ProfileMetadata,
  type ProfileSkin,
  type StoredAccount
} from '../store/accounts'
import { skinUrl } from '../util/skin'
import { refreshWithMsmc } from './msmc'

import { T } from '../util/t'
const API = 'https://api.minecraftservices.com'

const TOKEN_MARGIN_MS = 15_000

const PROFILE_MAX_AGE_MS = 5 * 60_000

interface ProfileResponse {
  id?: string
  name?: string
  skins?: ProfileSkin[]
  capes?: ProfileMetadata['capes']
}

const isActive = (state: string | undefined): boolean =>
  (state ?? '').toUpperCase() === 'ACTIVE'

let queue: Promise<unknown> = Promise.resolve()

function serialize<T>(op: () => Promise<T>): Promise<T> {
  const next = queue.then(op, op)
  queue = next.catch(() => undefined)
  return next
}

async function accountById(id: string): Promise<StoredAccount> {
  const data = await loadAccounts()
  const account = data.accounts.find((a) => a.id === id)
  if (!account) throw new Error(T('Аккаунт не найден'))
  return account
}

async function ensureToken(account: StoredAccount): Promise<StoredAccount> {
  if (account.offline) return account
  if (account.mcTokenExpires > Date.now() + TOKEN_MARGIN_MS) return account
  if (!account.refreshToken) {
    throw new Error(T('Токен истёк - войди заново через «Добавить аккаунт»'))
  }
  return await refreshWithMsmc(account)
}

async function describeResponse(res: Response): Promise<string> {
  let detail = ''
  try {
    const body = (await res.json()) as { error?: string; errorMessage?: string }
    detail = body.errorMessage || body.error || ''
  } catch {

  }
  if (res.status === 401) return T('Сессия Minecraft истекла - нажми «Обновить профиль»')
  if (detail.includes('does not own cape')) return T('У этого аккаунта нет такого плаща')
  if (detail.includes('Invalid bearer')) return T('Токен Minecraft не прошёл - обнови профиль')
  return T('Minecraft Services отказал ({status}){v}', { status: res.status, v: detail ? `: ${detail}` : '' })
}

async function mcSend<T>(
  account: StoredAccount,
  path: string,
  init: {
    method?: string
    json?: unknown
    formData?: FormData
  } = {}
): Promise<{ account: StoredAccount; data: T | null }> {
  const fresh = await ensureToken(account)
  const headers: Record<string, string> = { authorization: `Bearer ${fresh.mcToken}` }
  let body: BodyInit | undefined
  if (init.json !== undefined) {
    headers['content-type'] = 'application/json'
    body = JSON.stringify(init.json)
  } else if (init.formData) {
    body = init.formData 
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  try {
    const res = await fetch(API + path, {
      method: init.method ?? 'GET',
      headers,
      body,
      signal: controller.signal
    })
    if (!res.ok) throw new Error(await describeResponse(res))
    const text = await res.text()
    return { account: fresh, data: text ? (JSON.parse(text) as T) : null }
  } finally {
    clearTimeout(timer)
  }
}


async function applyProfile(
  account: StoredAccount,
  profile: ProfileResponse
): Promise<StoredAccount> {
  const meta: ProfileMetadata = {

    skins: (profile.skins ?? []).map((s) => ({ ...s, url: skinUrl(s.url) ?? s.url })),
    capes: (profile.capes ?? []).map((c) => ({ ...c, url: skinUrl(c.url) ?? c.url }))
  }
  const active = meta.skins.find((s) => isActive(s.state)) ?? meta.skins[0]
  const updated: StoredAccount = {
    ...account,
    profileMetadata: meta,
    profileFetchedAt: Date.now(),
    ...(active?.url ? { skinUrl: skinUrl(active.url) ?? account.skinUrl } : {})
  }
  await upsertAccount(updated)
  return updated
}


async function refreshProfileNow(id: string): Promise<StoredAccount> {
  const account = await accountById(id)
  if (account.offline) {
    throw new Error(T('Локальный аккаунт работает без Microsoft-профиля'))
  }
  const { account: fresh, data } = await mcSend<ProfileResponse>(
    account,
    '/minecraft/profile'
  )
  if (!data) throw new Error(T('Minecraft не вернул профиль'))
  return await applyProfile(fresh, data)
}


export function refreshProfile(id: string): Promise<StoredAccount> {
  return serialize(() => refreshProfileNow(id))
}


export function setActiveCape(id: string, capeId: string | null): Promise<StoredAccount> {
  return serialize(async () => {
    const account = await accountById(id)
    if (account.offline) {
      throw new Error(T('Плащи есть только у лицензионных Microsoft-аккаунтов'))
    }
    const { account: fresh, data } = await mcSend<ProfileResponse>(
      account,
      '/minecraft/profile/capes/active',
      capeId ? { method: 'PUT', json: { capeId } } : { method: 'DELETE' }
    )
    if (data) return await applyProfile(fresh, data)
    const again = await mcSend<ProfileResponse>(fresh, '/minecraft/profile')
    if (!again.data) throw new Error(T('Minecraft не вернул профиль'))
    return await applyProfile(again.account, again.data)
  })
}


export function setActiveSkin(id: string, skinId: string): Promise<StoredAccount> {
  return serialize(async () => {
    let account = await accountById(id)
    if (account.offline) {
      throw new Error(T('Скины есть только у лицензионных Microsoft-аккаунтов'))
    }
    let skin = account.profileMetadata?.skins.find((s) => s.id === skinId)
    if (!skin) {

      account = await refreshProfileNow(id)
      skin = account.profileMetadata?.skins.find((s) => s.id === skinId)
    }
    if (!skin) throw new Error(T('Этот скин больше не состоит в профиле'))

    const { account: fresh, data } = await mcSend<ProfileResponse>(
      account,
      '/minecraft/profile/skins',
      {
        method: 'POST',
        json: {
          variant: (skin.variant ?? 'CLASSIC').toLowerCase(),
          url: skin.url
        }
      }
    )
    if (data) return await applyProfile(fresh, data)
    const again = await mcSend<ProfileResponse>(fresh, '/minecraft/profile')
    if (!again.data) throw new Error(T('Minecraft не вернул профиль'))
    return await applyProfile(again.account, again.data)
  })
}


async function sendSkin(
  account: StoredAccount,
  bytes: Uint8Array<ArrayBuffer>,
  variant: 'classic' | 'slim',
  fileName: string
): Promise<StoredAccount> {
  const form = new FormData()
  form.append('variant', variant)
  form.append('file', new Blob([bytes], { type: 'image/png' }), fileName)

  const { account: fresh, data } = await mcSend<ProfileResponse>(
    account,
    '/minecraft/profile/skins',
    { method: 'POST', formData: form }
  )
  if (data) return await applyProfile(fresh, data)
  const again = await mcSend<ProfileResponse>(fresh, '/minecraft/profile')
  if (!again.data) throw new Error(T('Minecraft не вернул профиль'))
  return await applyProfile(again.account, again.data)
}


const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const MAX_SKIN_BYTES = 2 * 1024 * 1024

function assertPngTexture(bytes: Uint8Array): void {
  const buf = Buffer.from(bytes)
  if (buf.length < 24 || buf.length > MAX_SKIN_BYTES) {
    throw new Error(T('Текстура скина должна быть PNG размером до 2 МБ'))
  }
  if (!buf.subarray(0, 8).equals(PNG_MAGIC)) {
    throw new Error(T('Файл должен быть изображением PNG'))
  }
  const width = buf.readUInt32BE(16)
  const height = buf.readUInt32BE(20)
  if (width < 1 || height < 1 || width > 4096 || height > 4096) {
    throw new Error(T('Некорректный размер текстуры скина'))
  }
}


export function uploadSkin(
  id: string,
  filePath: string,
  variant: 'classic' | 'slim'
): Promise<StoredAccount> {
  return serialize(async () => {
    const account = await accountById(id)
    if (account.offline) {
      throw new Error(T('Скины есть только у лицензионных Microsoft-аккаунтов'))
    }
    if (!/\.png$/i.test(filePath)) {
      throw new Error(T('Файл скина должен иметь расширение PNG'))
    }
    const bytes = await readFile(filePath)
    assertPngTexture(bytes)
    return await sendSkin(account, new Uint8Array(bytes), variant, basename(filePath))  })
}


export async function autoRefreshAccounts(): Promise<boolean> {
  const data = await loadAccounts()
  let changed = false
  for (const account of data.accounts) {
    if (account.offline) continue
    let acc = account

    if (acc.mcTokenExpires <= Date.now()) {
      if (!acc.refreshToken) continue
      try {
        acc = await refreshWithMsmc(acc)
        changed = true
        console.log(T('[Aeterna] токен обновлён автоматически: {username}', { username: acc.username }))
      } catch (err) {
        console.warn(T('[Aeterna] не удалось обновить токен {username}:', { username: acc.username }), err)
        continue 
      }
    }

    const stale = Date.now() - (acc.profileFetchedAt ?? 0) > PROFILE_MAX_AGE_MS
    if (!acc.profileMetadata || stale) {
      try {
        await refreshProfile(acc.id)
        changed = true
      } catch (err) {
        console.warn(T('[Aeterna] не удалось обновить профиль {username}:', { username: acc.username }), err)
      }
    }
  }
  return changed
}
