import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RotateCcw, TriangleAlert } from 'lucide-react'

import { T } from '@/lib/t'
import { useUi } from '@/store/ui'
import { scrubCrashLog } from '@/lib/ai'
interface Props {
  children: ReactNode

  area?: string
}

interface State {
  error: Error | null
  info: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, info: '' }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const where = info.componentStack?.split('\n').slice(1, 3).join(' ').trim() ?? ''
    this.setState({ info: where })

    const report = {
      source: 'renderer' as const,
      message: error.message || T('Неизвестная ошибка интерфейса'),
      stack: error.stack ?? '',
      details: `${this.props.area ?? T('Страница')}: ${where}`
    }
    useUi.getState().setCrashReport({
      ...report,
      id: `renderer-${Date.now()}`,
      occurredAt: new Date().toISOString()
    })
    void window.aeterna?.app.reportCrash(report)

    console.error(T('[Aeterna] Ошибка рендера:'), error, info.componentStack)
    window.dispatchEvent(
      new CustomEvent('aeterna:render-error', {
        detail: { message: error.message, stack: error.stack ?? '', where }
      })
    )
  }

  render(): ReactNode {
    const { error, info } = this.state
    if (!error) return this.props.children

    return (
      <div className="grid h-full place-items-center p-8">
        <div className="max-w-[520px] rounded-[16px] border border-[rgba(var(--danger-rgb),0.28)] bg-[rgba(var(--danger-rgb),0.06)] p-6">
          <div className="flex items-start gap-3">
            <TriangleAlert className="mt-0.5 size-5 shrink-0 text-[var(--danger)]" />
            <div className="min-w-0">
              <div className="text-[15px] font-medium text-[var(--text)]">{T('{v} не отрисовалась', { v: this.props.area ?? T('Страница') })}</div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-dim)]">{T('Интерфейс поймал ошибку вместо того, чтобы показать пустой экран. Подробности ниже - их можно скопировать и отправить разработчику.')}</p>

              <pre className="mono selectable mt-3 max-h-[160px] overflow-auto rounded-[12px] bg-black/30 p-3 text-[11px] leading-relaxed text-[var(--danger)]">
                {error.message}
                {info && `\n${info}`}
              </pre>

              <div className="mt-4 flex flex-wrap justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => this.setState({ error: null, info: '' })}
                  className="h-9 rounded-[10px] bg-white/8 px-4 text-[13px] font-medium text-[var(--text)] transition-colors hover:bg-white/12"
                >{T('Попробовать снова')}</button>
                <button
                  type="button"
                  onClick={() => {
                    const message = scrubCrashLog([
                      `Привет! В лаунчере Aeterna произошёл сбой: "${error.message}".`,
                      'Из-за чего это точно может быть? Объясни, пожалуйста, и подскажи, как исправить.',
                      error.stack ? `\nСтек ошибки:\n${error.stack}` : '',
                      info ? `\nКомпонент: ${info}` : ''
                    ].join('\n'))
                    useUi.getState().dismissCrashReport()
                    void window.aeterna?.app.clearCrashReport()
                    this.setState({ error: null, info: '' }, () => {
                      useUi.getState().sendToAi(message)
                    })
                  }}
                  className="flex h-9 items-center gap-2 rounded-[10px] border border-[var(--stroke)] px-4 text-[13px] font-medium text-[var(--text)] transition-colors hover:bg-white/8"
                >
                  {T('Отправить в ИИ')}
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="btn-primary flex h-9 items-center gap-2 rounded-[10px] px-4 text-[13px] font-medium"
                >
                  <RotateCcw className="size-4" />{T('Перезагрузить')}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }
}