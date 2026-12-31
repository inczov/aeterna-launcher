import { AlertTriangle, Bot, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useUi } from '@/store/ui'
import { T } from '@/lib/t'
import { scrubCrashLog } from '@/lib/ai'

export function CrashNotice(): JSX.Element | null {
  const report = useUi((s) => s.crashReport)
  const dismiss = useUi((s) => s.dismissCrashReport)

  if (!report) return null

  const sendToAi = (): void => {
    const details = scrubCrashLog([report.stack, report.details].filter(Boolean).join('\n\n'))
    const message = scrubCrashLog([
      `Привет! Лаунчер Aeterna крашнулся с ошибкой "${report.message}".`,
      'Из-за чего это точно может быть? Объясни, пожалуйста, и подскажи, как исправить.',
      details ? `\nТехнические детали:\n${details}` : '',
      `\nВремя сбоя: ${report.occurredAt}`
    ].filter(Boolean).join('\n'))

    useUi.getState().dismissCrashReport()
    void window.aeterna?.app.clearCrashReport()
    useUi.getState().sendToAi(message)
  }

  const dismissNotice = (): void => {
    dismiss()
    void window.aeterna?.app.clearCrashReport()
  }

  return (
    <div className="mx-4 mt-3 flex shrink-0 items-center gap-3 rounded-[14px] border border-[rgba(var(--danger-rgb),0.28)] bg-[rgba(var(--danger-rgb),0.08)] px-4 py-3">
      <AlertTriangle className="size-5 shrink-0 text-[var(--danger)]" />
      <div className="min-w-0 grow">
        <div className="text-[13px] font-semibold text-[var(--text)]">
          {T('Aeterna восстановилась после сбоя')}
        </div>
        <div className="mono mt-0.5 truncate text-[11.5px] text-[var(--danger)]" title={report.message}>
          {report.message}
        </div>
      </div>
      <Button size="sm" variant="primary" icon={<Bot className="size-4" />} onClick={sendToAi}>
        {T('Отправить в ИИ')}
      </Button>
      <button
        type="button"
        onClick={dismissNotice}
        aria-label={T('Закрыть уведомление о сбое')}
        className="grid size-8 shrink-0 place-items-center rounded-[9px] text-[var(--text-mute)] transition-colors hover:bg-white/8 hover:text-[var(--text)]"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
