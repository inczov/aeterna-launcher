import { systemPrompt, type AiBuildContext } from './prompt'
import { loadAiApiKey } from './key-store'

const REQUEST_TIMEOUT_MS = 35_000
const MAX_MESSAGE_LENGTH = 24_000
const MAX_MESSAGES = 24

interface Provider {
  name: string
  url: string
  model: string
  key?: string
}

export interface AiAskPayload {
  messages: { role: 'user' | 'assistant'; content: string }[]
  mode: 'chat' | 'crash'
  context?: AiBuildContext
}

export type AiAskReply =
  | { ok: true; text: string }
  | {
      ok: false
      code: 'offline' | 'timeout' | 'cooldown' | 'auth' | 'credits' | 'forbidden' | 'provider' | 'error'
      waitMs?: number
    }

function waitMsFrom(response: Response): number {
  const retryAfter = response.headers.get('retry-after')
  if (retryAfter) {
    const seconds = Number(retryAfter)
    if (Number.isFinite(seconds)) return Math.max(1_000, seconds * 1000)
    const date = Date.parse(retryAfter)
    if (Number.isFinite(date)) return Math.max(1_000, date - Date.now())
  }
  return 45_000
}

function textFromContent(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) {
    return value
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object' && 'text' in part) {
          return String((part as { text?: unknown }).text ?? '')
        }
        return ''
      })
      .join('\n')
      .trim()
  }
  return ''
}

function mapHttpError(response: Response): AiAskReply {
  if (response.status === 401) return { ok: false, code: 'auth' }
  if (response.status === 402) return { ok: false, code: 'credits' }
  if (response.status === 403) return { ok: false, code: 'forbidden' }
  if (response.status === 429) {
    return { ok: false, code: 'cooldown', waitMs: waitMsFrom(response) }
  }
  if (response.status >= 500) return { ok: false, code: 'provider' }
  return { ok: false, code: 'error' }
}

async function callProvider(
  provider: Provider,
  body: Record<string, unknown>
): Promise<string | AiAskReply> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (provider.key) headers.Authorization = `Bearer ${provider.key}`

  try {
    const response = await fetch(provider.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...body, model: provider.model }),
      signal: controller.signal
    })
    if (!response.ok) return mapHttpError(response)
    const data = (await response.json()) as {
      choices?: { message?: { content?: unknown } }[]
    }
    const text = textFromContent(data.choices?.[0]?.message?.content)
    if (!text) return { ok: false, code: 'provider' }
    return text
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { ok: false, code: 'timeout' }
    }
    return { ok: false, code: 'offline' }
  } finally {
    clearTimeout(timeout)
  }
}

export async function askAi(payload: AiAskPayload): Promise<AiAskReply> {
  const messages = Array.isArray(payload?.messages)
    ? payload.messages
        .slice(-MAX_MESSAGES)
        .filter((message) => message && (message.role === 'user' || message.role === 'assistant'))
        .map((message) => ({
          role: message.role,
          content: String(message.content ?? '').slice(-MAX_MESSAGE_LENGTH)
        }))
    : []

  if (!messages.length || !messages.some((message) => message.role === 'user')) {
    return { ok: false, code: 'provider' }
  }

  const body: Record<string, unknown> = {
    messages: [
      {
        role: 'system',
        content: systemPrompt(payload.mode === 'crash' ? 'crash' : 'chat', payload.context)
      },
      ...messages
    ],
    temperature: 0.35,
    max_tokens: 1_400,
    stream: false
  }

  const key = await loadAiApiKey()
  const providers: Provider[] = [
    {
      name: 'vireonix',
      url: 'https://vireonix.ai/v1/chat/completions',
      model: 'auto'
    },
    {
      name: 'ovh',
      url: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions',
      model: 'Qwen3.5-9B'
    }
  ]
  if (key) {
    providers.unshift({
      name: 'pollinations',
      url: 'https://gen.pollinations.ai/v1/chat/completions',
      model: 'openai/gpt-5.4-nano',
      key
    })
  }

  let last: AiAskReply = { ok: false, code: 'provider' }
  for (const provider of providers) {
    const result = await callProvider(provider, body)
    if (typeof result === 'string') return { ok: true, text: result }
    last = result
  }
  return last
}
