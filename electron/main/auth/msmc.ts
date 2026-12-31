import { Auth } from 'msmc'
import { BrowserWindow } from 'electron'
import { upsertAccount, type StoredAccount } from '../store/accounts'
import { skinUrl } from '../util/skin'

import { T } from '../util/t'

const CLIENT_ID = '00000000402b5328'
const REDIRECT = 'https://login.live.com/oauth20_desktop.srf'

export type MsmcProgress = (stage: string) => void

function authorizeUrl(): string {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT,
    scope: 'XboxLive.signin offline_access',
    prompt: 'select_account',
    mkt: 'ru-RU'
  })
  return `https://login.live.com/oauth20_authorize.srf?${params.toString()}`
}

function successPage(): string {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Aeterna Launcher</title>
<style>
html,body{margin:0;height:100%;background:#0b0b12;color:#f5f5f7;font-family:Inter,Segoe UI,Arial,sans-serif;display:grid;place-items:center}
.box{text-align:center}
.logo{font-size:19px;font-weight:700;letter-spacing:.04em;margin-bottom:42px}
.tick{width:58px;height:58px;border-radius:50%;background:#12351f;color:#4ade80;display:grid;place-items:center;margin:0 auto 22px;font-size:30px}
h1{font-size:19px;margin:0 0 10px}
p{font-size:13px;color:#9b9ba8;margin:0}
</style></head><body><div class="box">
<div class="logo">Aeterna Launcher</div>
<div class="tick">&#10003;</div>
<h1>${T('Вход через Microsoft подтверждён')}</h1>
<p>${T('Можно закрыть это окно и вернуться в Aeterna Launcher.')}</p>
</div></body></html>`
}

async function obtainCode(onProgress?: MsmcProgress): Promise<string> {
  const win = new BrowserWindow({
    width: 500,
    height: 680,
    resizable: false,
    title: T('Вход в Microsoft'),
    backgroundColor: '#0b0b12',
    autoHideMenuBar: true
  })
  win.setMenu(null)
  onProgress?.(T('Открываем вход в Microsoft'))

  return await new Promise<string>((resolve, reject) => {
    let settled = false

    const done = (code: string): void => {
      if (settled) return
      settled = true
      void win
        .loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(successPage()))
        .catch(() => undefined)
      const timer = setTimeout(() => {
        if (!win.isDestroyed()) win.close()
      }, 2500)
      timer.unref?.()
      resolve(code)
    }

    const fail = (error: Error): void => {
      if (settled) return
      settled = true
      if (!win.isDestroyed()) win.close()
      reject(error)
    }

    win.on('closed', () => fail(new Error(T('Вход в Microsoft отменён'))))

    const catchRedirect = (url: string): void => {
      if (!url.startsWith(REDIRECT)) return
      const query = url.includes('?') ? url.slice(url.indexOf('?') + 1) : ''
      const params = new URLSearchParams(query)
      const code = params.get('code')
      if (code) {
        done(code)
        return
      }
      const error = params.get('error')
      if (error) fail(new Error(T('Microsoft не вернул код доступа: {error}', { error })))
    }

    win.webContents.on('will-navigate', (_details, url) => catchRedirect(url))
    win.webContents.on('did-finish-load', () => catchRedirect(win.webContents.getURL()))
    void win.loadURL(authorizeUrl()).catch((err: unknown) => {
      fail(err instanceof Error ? err : new Error(String(err)))
    })
  })
}

export async function loginWithMsmc(onProgress?: MsmcProgress): Promise<StoredAccount> {
  const auth = new Auth({
    client_id: CLIENT_ID,
    redirect: REDIRECT,
    prompt: 'select_account'
  })

  const code = await obtainCode(onProgress)
  onProgress?.(T('Получаем токены Xbox Live и Minecraft'))
  const xbox = await auth.login(code, REDIRECT)

  const minecraft = await xbox.getMinecraft()
  const profile = minecraft.profile

  if (!profile) {
    throw new Error(T('Microsoft не вернул профиль Minecraft.'))
  }

  const entitlements = await minecraft.entitlements().catch(() => [] as string[])
  const ownsGame =
    !minecraft.isDemo() &&
    (entitlements.includes('product_minecraft') ||
      entitlements.includes('game_minecraft') ||
      profile.id.length > 0)

  if (!ownsGame) {
    throw new Error(
      T('На этом аккаунте нет лицензии Minecraft: Java Edition. Купи игру или оформи Game Pass.')
    )
  }

  const account: StoredAccount = {
    id: profile.id,
    username: profile.name,
    uuid: profile.id,
    offline: false,
    mcToken: minecraft.mcToken,
    mcTokenExpires: minecraft.exp,
    refreshToken: xbox.save(),
    addedAt: Date.now(),
    lastUsedAt: Date.now(),
    favourite: false,
    skinUrl: skinUrl(profile.skins?.[0]?.url)
  }

  await upsertAccount(account)
  return account
}

let refreshQueue: Promise<unknown> = Promise.resolve()

function serialize<T>(op: () => Promise<T>): Promise<T> {
  const next = refreshQueue.then(op, op)
  refreshQueue = next.catch(() => undefined)
  return next
}

export async function refreshWithMsmc(
  account: StoredAccount
): Promise<StoredAccount> {
  return await serialize(async () => {
  if (!account.refreshToken) {
    throw new Error(T('Нет refresh token - нужно войти заново.'))
  }

  const auth = new Auth({ client_id: CLIENT_ID, redirect: REDIRECT })
  const xbox = await auth.refresh(account.refreshToken)
  const minecraft = await xbox.getMinecraft()
  const profile = minecraft.profile

  const updated: StoredAccount = {
    ...account,
    id: account.id,
    username: profile?.name || account.username,
    uuid: profile?.id || account.uuid,
    mcToken: minecraft.mcToken,
    mcTokenExpires: minecraft.exp,
    refreshToken: xbox.save() || account.refreshToken,
    lastUsedAt: Date.now()
  }

  await upsertAccount(updated)
  return updated
  })
}
