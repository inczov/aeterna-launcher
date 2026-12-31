import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bot, FileText, Send, Sparkles, Trash2, Upload, UserRound } from 'lucide-react'
import clsx from 'clsx'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/Button'
import { useSettings } from '@/store/settings'
import { useInstances } from '@/store/instances'
import { gameApi } from '@/lib/api'
import { T } from '@/lib/t'
import { askAi, cooldownRemaining, localRefusal, scrubCrashLog, type AiMessage } from '@/lib/ai'
import { executeBuildRequest, parseBuildRequest } from '@/lib/aiBuild'
import type { AiBuildContext } from '../../electron/preload/index'
import { sfx } from '@/lib/sound'
import { useUi } from '@/store/ui'

export function AiAssistant(): JSX.Element {
  const animations = useSettings((s) => s.animations)
  const gameDir = useSettings((s) => s.gameDir)
  const instances = useInstances((s) => s.instances)
  const aiRequest = useUi((s) => s.aiRequest)
  const consumeAiRequest = useUi((s) => s.consumeAiRequest)
  const [versions, setVersions] = useState<string[]>([])
  const [messages, setMessages] = useState<AiMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attached, setAttached] = useState<{ name: string; text: string } | null>(null)
  const [cooldown, setCooldown] = useState(() => cooldownRemaining())

  const fileRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const handledAiRequest = useRef<string | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setCooldown(cooldownRemaining()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let alive = true
    void gameApi
      .manifest(gameDir)
      .then((data) => {
        if (!alive) return
        setVersions(
          data.versions
            .filter((v) => v.type === 'release')
            .sort((a, b) => b.releaseTime.localeCompare(a.releaseTime))
            .slice(0, 60)
            .map((v) => v.id)
        )
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [gameDir])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, busy, error])

  const suggestions = [
    T('Почему игра вылетает при запуске?'),
    T('Какие моды ускоряют Minecraft?'),
    T('Как выбрать версию Java для сборки?')
  ]

  const readLog = async (file: File | undefined): Promise<void> => {
    if (!file) return
    sfx.click()
    const text = scrubCrashLog(await file.text())
    setAttached({ name: file.name, text })
    setError(null)
  }

  const send = async (preset?: string, forceCrash = false): Promise<void> => {
    if (busy || (cooldown > 0 && !forceCrash)) return
    const crash = Boolean(attached) || forceCrash
    const content = forceCrash && preset ? preset : attached
      ? `${T('Разбери этот crash-лог и скажи, что отключить:')}\n\n${attached.text}`
      : (preset ?? draft).trim()
    if (!content) return

    sfx.click()
    const next: AiMessage[] = [...messages, { role: 'user', content }]
    if (!crash) {
      const refusal = localRefusal(content)
      if (refusal) {
        setMessages([...next, { role: 'assistant', content: refusal }])
        return
      }
    }
    setMessages(next)
    setDraft('')
    setAttached(null)
    setError(null)
    setBusy(true)
    try {
      const context: AiBuildContext = {
        versions: versions.slice(0, 60),
        builds: await Promise.all(
          instances.slice(0, 6).map(async (i) => {
            let mods: string[] = []
            try {
              const found = await gameApi.installedProjects(gameDir, i.id)
              mods = found.slugs.slice(0, 40)
            } catch {
              mods = []
            }
            return { name: i.name, version: i.versionId, loader: i.loader, mods }
          })
        )
      }
      const answer = await askAi(next, crash ? 'crash' : 'chat', context)
      const request = parseBuildRequest(answer)
      if (request) {
        const result = await executeBuildRequest(request, versions)
        setMessages([...next, { role: 'assistant', content: result.text }])
      } else {
        setMessages([...next, { role: 'assistant', content: answer }])
      }
      sfx.success()
    } catch (e) {
      setError(e instanceof Error ? e.message : T('ИИ не ответил. Попробуй ещё раз позже.'))
      sfx.error()
    } finally {
      setBusy(false)
      setCooldown(cooldownRemaining())
    }
  }

  const clear = (): void => {
    sfx.click()
    setMessages([])
    setAttached(null)
    setDraft('')
    setError(null)
  }

  useEffect(() => {
    if (!aiRequest || handledAiRequest.current === aiRequest.id) return
    if (busy) return
    handledAiRequest.current = aiRequest.id
    consumeAiRequest(aiRequest.id)
    void send(aiRequest.message, true)
  }, [aiRequest?.id, busy])

  const disabled = busy || cooldown > 0

  return (
    <div className="flex h-full flex-col overflow-hidden p-5">
      <PageHeader
        title={T('ИИ-помощник')}
        subtitle={T('Помощник по Aeterna, Minecraft и модам. Работает без ключа и регистрации.')}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              icon={<Trash2 className="size-4" />}
              onClick={clear}
              disabled={!messages.length && !attached}
            >
              {T('Очистить чат')}
            </Button>
          </>
        }
      />

      <div className="flex min-h-0 grow flex-col gap-3">
        <div
          ref={scrollRef}
          className="panel flex min-h-0 grow flex-col gap-3 overflow-y-auto p-4"
        >
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="grid size-14 place-items-center rounded-[18px] bg-white/[0.06] text-[var(--accent-2)]">
                <Bot className="size-7" />
              </div>
              <div className="mt-3 text-[15px] font-medium">{T('Привет! Чем помочь?')}</div>
              <p className="mt-1 max-w-[460px] text-[12.5px] leading-relaxed text-[var(--text-mute)]">
                {T('Спроси про Minecraft, моды и лаунчер или прикрепи crash-лог — ИИ объяснит причину вылета и что делать.')}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {suggestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onMouseEnter={() => sfx.hover()}
                    onClick={() => void send(prompt)}
                    disabled={disabled}
                    className="rounded-full border border-[var(--stroke)] px-3 py-1.5 text-[12px] text-[var(--text-dim)] transition-colors hover:bg-white/5 hover:text-[var(--text)] disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          <AnimatePresence initial={false}>
            {messages.map((message, index) => (
              <motion.div
                key={`${index}-${message.role}`}
                initial={animations ? { opacity: 0, y: 8 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className={clsx('flex gap-2.5', message.role === 'user' && 'justify-end')}
              >
                {message.role === 'assistant' && (
                  <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-[9px] bg-white/[0.06] text-[var(--accent-2)]">
                    <Sparkles className="size-4" />
                  </span>
                )}
                <div
                  className={clsx(
                    'max-w-[78%] whitespace-pre-wrap rounded-[16px] px-4 py-3 text-[13px] leading-relaxed',
                    message.role === 'user'
                      ? 'bg-[var(--text)] text-[var(--bg)]'
                      : 'bg-white/[0.05] text-[var(--text)]'
                  )}
                >
                  {message.content}
                </div>
                {message.role === 'user' && (
                  <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-[9px] bg-white/[0.06] text-[var(--text-dim)]">
                    <UserRound className="size-4" />
                  </span>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {busy && (
            <div className="flex items-center gap-2 text-[12.5px] text-[var(--text-mute)]">
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="size-1.5 rounded-full bg-[var(--text-mute)]"
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1, repeat: Infinity, delay: i * 0.18 }}
                  />
                ))}
              </span>
              {T('ИИ думает…')}
            </div>
          )}
        </div>

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-[12px] border border-[rgba(var(--danger-rgb),0.3)] bg-[rgba(var(--danger-rgb),0.08)] px-3.5 py-2.5 text-[12.5px] text-[var(--danger)]"
            >
              {error}
            </motion.div>
          )}
          {attached && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2.5 rounded-[12px] bg-white/5 px-3.5 py-2.5"
            >
              <FileText className="size-4 shrink-0 text-[var(--accent-2)]" />
              <span className="grow truncate text-[12.5px]">{attached.name}</span>
              <span className="text-[11px] text-[var(--text-mute)]">
                {T('лог прикреплён')}
              </span>
              <button
                type="button"
                aria-label={T('Убрать лог')}
                onClick={() => setAttached(null)}
                className="text-[var(--text-mute)] transition-colors hover:text-[var(--text)]"
              >
                <Trash2 className="size-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="panel flex items-end gap-2 p-2.5">
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.log,.json"
            className="hidden"
            onChange={(e) => void readLog(e.target.files?.[0])}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={<Upload className="size-4" />}
            onClick={() => fileRef.current?.click()}
            disabled={disabled}
          >
            {T('Crash-лог')}
          </Button>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            placeholder={T('Напиши вопрос…')}
            rows={1}
            className="max-h-32 min-h-[40px] grow resize-none rounded-[12px] bg-white/5 px-3.5 py-2.5 text-[13px] text-[var(--text)] outline-none placeholder:text-[var(--text-mute)] focus:bg-white/8"
          />
          <Button
            variant="primary"
            size="sm"
            icon={<Send className="size-4" />}
            loading={busy}
            disabled={disabled || (!draft.trim() && !attached)}
            onClick={() => void send()}
          >
            {cooldown > 0 ? T('Подожди {n} сек.', { n: Math.ceil(cooldown / 1000) }) : T('Отправить')}
          </Button>
        </div>
      </div>
    </div>
  )
}
