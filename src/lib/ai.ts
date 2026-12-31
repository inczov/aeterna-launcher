import { T } from '@/lib/t'
import { aiApi } from '@/lib/api'
import type { AiAskPayload, AiBuildContext } from '../../electron/preload/index'

const STORAGE_KEY = 'aeterna.ai.lastRequest'
export const AI_COOLDOWN_MS = 45_000
const LOG_LIMIT = 6000

export interface AiMessage {
  role: 'user' | 'assistant'
  content: string
}

export function scrubCrashLog(raw: string): string {
  return String(raw ?? '')
    .replace(/(--accessToken\s+)\S+/gi, '$1***')
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer ***')
    .replace(/\bsk_[A-Za-z0-9._-]{8,}/g, 'sk_***')
    .replace(/\b[a-z]:[\\/]+users[\\/]+[^\\/\r\n]+/gi, '~')
    .replace(/\/(?:home|Users)\/[^/\r\n]+/g, '~')
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '***@***')
    .slice(-LOG_LIMIT)
}

export function lastRequestAt(): number {
  const raw = window.localStorage.getItem(STORAGE_KEY)
  const value = Number(raw)
  return Number.isFinite(value) ? value : 0
}

export function cooldownRemaining(now: number = Date.now()): number {
  return Math.max(0, lastRequestAt() + AI_COOLDOWN_MS - now)
}

export function markRequested(at: number = Date.now()): void {
  window.localStorage.setItem(STORAGE_KEY, String(at))
}

export function localRefusal(text: string): string | null {
  const bad =
    /(?:напиши|напиши\s+код|создай\s+код|сгенерируй|дай\s+код|код\s+для|пиши\s+код|скрипт|write\s+(?:a\s+)?(?:code|script|program)|generate\s+(?:code|script)|python|javascript|php|sql|exploit|взлом|чит[а-я]*|хак|hack|crack)/i.test(
      text
    )
  if (!bad) return null
  return T('Я отвечаю только по лаунчеру, Minecraft и модам. Спроси про сборку, моды или вылет.')
}

export async function askAi(
  messages: AiMessage[],
  mode: 'chat' | 'crash',
  context?: AiBuildContext
): Promise<string> {
  const payload: AiAskPayload = {
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
    mode,
    context
  }
  const result = await aiApi.ask(payload)
  if (result.ok) {
    markRequested()
    return result.text
  }
  if (result.code === 'missing-key') {
    throw new Error(T('Для работы ИИ добавь личный API-ключ Pollinations в этом разделе.'))
  }
  if (result.code === 'offline') {
    throw new Error(T('Нет связи с ИИ. Проверь интернет и попробуй ещё раз.'))
  }
  if (result.code === 'timeout') {
    throw new Error(T('ИИ-сервер слишком долго не отвечает. Попробуй ещё раз.'))
  }
  if (result.code === 'auth') {
    throw new Error(T('Pollinations отклонил API-ключ. Проверь его или создай новый.'))
  }
  if (result.code === 'credits') {
    throw new Error(T('У API-ключа Pollinations закончился доступный баланс или лимит. Проверь его в личном кабинете.'))
  }
  if (result.code === 'forbidden') {
    throw new Error(T('У API-ключа нет разрешения на выбранную модель. Создай ключ с доступом к текстовым моделям.'))
  }
  if (result.code === 'provider') {
    throw new Error(T('Сервис ИИ временно недоступен. Попробуй позже.'))
  }
  if (result.code === 'cooldown') {
    const wait = result.waitMs ?? AI_COOLDOWN_MS
    markRequested(Date.now() - (AI_COOLDOWN_MS - wait))
    throw new Error(
      T('Pollinations ограничил частоту запросов. Подожди {n} сек. и попробуй снова.', {
        n: Math.max(1, Math.ceil(wait / 1000))
      })
    )
  }
  throw new Error(T('ИИ не ответил. Попробуй ещё раз позже.'))
}
