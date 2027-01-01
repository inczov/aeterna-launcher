import { Client } from '@xhayper/discord-rpc'
import { DISCORD_ICON_KEY, MINECRAFT_ICON_URL } from './client-id'

import { T } from '../util/t'
export interface DiscordStatus {

  enabled: boolean

  connected: boolean

  configured: boolean

  error: string

  masked: string
}

export interface DiscordActivity {

  name?: string

  details?: string

  state?: string

  gameVersion?: string | null
  playing?: boolean
}

let client: Client | null = null
let connecting = false
let connected = false
let lastError = ''
let enabled = false
let startedAt = Date.now()
let activity: DiscordActivity = {}

export const discordStatus = (): DiscordStatus => ({
  enabled,
  connected,
  configured: false,
  error: lastError,
  masked: ''
})

export async function connectDiscord(clientId: string): Promise<DiscordStatus> {
  if (connecting) return discordStatus()
  connecting = true
  lastError = ''

  let pipeFound = false

  try {
    await disconnectDiscord()

    const c = new Client({ clientId: clientId.trim() })

    c.on('debug', (msg: unknown) => {
      if (typeof msg === 'string' && msg.includes('Discord client path')) pipeFound = true
    })

    c.on('ready', () => {
      connected = true
      lastError = ''
      void pushActivity()
    })
    c.on('disconnected', () => {
      connected = false
    })
    c.on('error', (err: Error) => {
      connected = false
      lastError = err?.message ?? String(err)
    })

    await c.login()

    client = c
    connected = true
    enabled = true
    startedAt = Date.now()
    await pushActivity()
  } catch (err) {
    connected = false
    client = null
    lastError = describeError(err, pipeFound)
  } finally {
    connecting = false
  }

  return discordStatus()
}

export async function disconnectDiscord(): Promise<void> {
  const current = client
  client = null
  connected = false
  if (!current) return
  try {
    await current.user?.clearActivity()
  } catch {

  }
  try {
    await current.destroy()
  } catch {

  }
}

export function setDiscordEnabled(value: boolean): void {
  enabled = value
  if (!value) void disconnectDiscord()
}

export function setDiscordActivity(next: DiscordActivity): void {
  activity = { ...activity, ...next }
  void pushActivity()
}

async function pushActivity(): Promise<void> {
  if (!client || !connected) return

  try {
    const playing = activity.playing === true
    await client.user?.setActivity({
      name: activity.name ?? 'Aeterna Launcher',
      type: 0,
      details: activity.details ?? 'Aeterna Launcher',
      ...(playing
        ? {
            largeImageKey: MINECRAFT_ICON_URL,
            largeImageText: activity.gameVersion
              ? `Minecraft ${activity.gameVersion}`
              : 'Minecraft'
          }
        : {
            largeImageKey: DISCORD_ICON_KEY,
            largeImageText: 'Aeterna Launcher'
          }),
      startTimestamp: startedAt,
      buttons: [{ label: 'Telegram: @aeternacom', url: 'https://t.me/aeternacom' }]
    })
  } catch (err) {
    lastError = describeError(err)
  }
}


function describeError(err: unknown, pipeFound = false): string {
  const text = err instanceof Error ? err.message : String(err)

  if (pipeFound && /timed out|timeout/i.test(text)) {
    return T('Discord не принял этот Application ID. Проверь, что он скопирован целиком.')
  }
  if (/4001|invalid|client id/i.test(text)) {
    return T('Discord не принял этот Application ID. Проверь, что он скопирован целиком.')
  }
  if (/pipe|ECONNREFUSED|ENOENT|not found|disconnected/i.test(text)) {
    return T('Discord не запущен. Rich Presence работает только в настольном клиенте Discord.')
  }
  return text.slice(0, 200)
}
