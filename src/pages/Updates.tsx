import { useEffect } from 'react'
import { useT } from '@/lib/i18n'
import { motion } from 'framer-motion'
import {
  CheckCircle2,
  CloudDownload,
  LoaderCircle,
  RefreshCw,
  RotateCw,
  Sparkles,
  TriangleAlert
} from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/Button'
import { useUpdates } from '@/store/updates'
import { sfx } from '@/lib/sound'
import { shellApi } from '@/lib/api'
import { releaseSummary } from '@/lib/release'

import { T } from '@/lib/t'
function Changelog({ notes }: { notes: string }): JSX.Element {
  const lines = notes.split('\n')
  const blocks: JSX.Element[] = []
  let items: string[] = []
  let heading = ''

  const flush = (key: string): void => {
    if (heading) {
      blocks.push(
        <div key={`h-${key}`} className="mb-1.5 mt-3 text-[13px] font-medium text-[var(--text)] first:mt-0">
          {heading.replace(/^#+\s*/, '')}
        </div>
      )
      heading = ''
    }
    if (items.length) {
      blocks.push(
        <ul key={`l-${key}`} className="flex flex-col gap-1">
          {items.map((item, i) => (
            <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-[var(--text-dim)]">
              <span className="mt-[7px] size-1 shrink-0 rounded-full bg-[var(--accent-2)]" />
              <span>{item.replace(/^[-*]\s*/, '')}</span>
            </li>
          ))}
        </ul>
      )
      items = []
    }
  }

  lines.forEach((raw, i) => {
    const line = raw.trim()
    if (!line) {
      flush(String(i))
      return
    }
    if (line.startsWith('#')) {
      flush(String(i))
      heading = line
      return
    }
    items.push(line)
  })
  flush('end')

  return <div className="flex flex-col">{blocks}</div>
}


export function Updates(): JSX.Element {
  const t = useT()
  const state = useUpdates()
  const listen = useUpdates((s) => s.listen)
  const refresh = useUpdates((s) => s.refresh)
  const check = useUpdates((s) => s.check)
  const download = useUpdates((s) => s.download)
  const install = useUpdates((s) => s.install)


  useEffect(() => {
    const off = listen()
    void refresh()
    return off
  }, [listen, refresh])

  useEffect(() => {
    const state = useUpdates.getState()
    if (!state.latest && !state.checking) void state.check()
  }, [])

  const { checking, downloading, installing, downloaded, percent, info, latest, error, checked } = state

  return (
    <div className="h-full overflow-y-auto p-5">
      <PageHeader
        title={t('page.updates.title')}
        subtitle={t('page.updates.subtitle')}
        actions={
          <Button
            variant="soft"
            size="sm"
            loading={checking}
            icon={<RefreshCw className="size-4" />}
            onClick={() => {
              sfx.click()
              void check()
            }}
          >{T('Проверить')}</Button>
        }
      />


      {info && (
        <motion.section
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="relative isolate mb-4 overflow-hidden rounded-[16px] border border-[var(--stroke)] bg-[var(--bg-elevated)]"
        >
          <div className="relative p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 rounded-full bg-[rgba(var(--success-rgb),0.14)] px-2.5 py-1 text-[11px] font-medium text-[var(--success)]">
                <Sparkles className="size-3" />{T('Доступно обновление')}</span>
              {info.releaseDate && (
                <span className="eyebrow">{T('вышло {releaseDate}', { releaseDate: info.releaseDate })}</span>
              )}
            </div>

            <h2 className="display mt-3 text-[30px] leading-tight">{T('Версия {v}', { v: info.releaseName || info.version })}</h2>
            <p className="mt-1.5 max-w-[56ch] text-[12.5px] leading-relaxed text-[var(--text-dim)]">{releaseSummary(info.notes)}</p>


            {info.notes && (
              <div className="mt-5">
                <div className="mb-2 text-[12px] font-medium text-[var(--text-mute)]">{T('Что изменилось')}</div>
                <div className="max-h-[240px] overflow-y-auto rounded-[16px] border border-[var(--stroke)] bg-black/25 p-4">
                  <Changelog notes={info.notes} />
                </div>
              </div>
            )}


            {info.releaseUrl && <Button variant="ghost" size="sm" onClick={() => void shellApi.open(info.releaseUrl!)}>{T('Открыть релиз на GitHub')}</Button>}
            <div className="mt-5">
              {downloading ? (
                <div>
                  <div className="mb-2 flex items-center justify-between text-[12.5px] text-[var(--text-dim)]">
                    <span className="flex items-center gap-2">
                      <CloudDownload className="size-4" />{T('Скачиваем обновление…')}</span>
                    <span className="tabular-nums">{percent}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      className="h-full rounded-full"
                      style={{
                        background: 'rgba(var(--accent-rgb),0.7)'
                      }}
                      animate={{ width: `${percent}%` }}
                      transition={{ duration: 0.4, ease: 'easeOut' }}
                    />
                  </div>
                </div>
              ) : installing ? (
                <Button variant="soft" size="lg" disabled icon={<LoaderCircle className="size-4" />}>
                  {T('Устанавливаем обновление…')}
                </Button>
              ) : downloaded ? (
                <Button
                  variant="primary"
                  size="lg"
                  icon={<RotateCw className="size-4" />}
                  onClick={() => {
                    sfx.click()
                    void install()
                  }}
                >{T('Перезапустить и обновить')}</Button>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  icon={<CloudDownload className="size-4" />}
                  onClick={() => {
                    sfx.click()
                    void download()
                  }}
                >{T('Скачать обновление')}</Button>
              )}
            </div>
          </div>
        </motion.section>
      )}


      {!info && !error && (
        <EmptyState
          icon={<CheckCircle2 className="size-6" />}
          title={T('У вас установлена самая свежая версия')}
          description={T('Новых релизов пока нет. Когда выйдет обновление - оно появится здесь и на главной странице.')}
          action={
            <Button
              variant="soft"
              size="sm"
              loading={checking}
              icon={<RefreshCw className="size-4" />}
              onClick={() => {
                sfx.click()
                void check()
              }}
            >{T('Проверить сейчас')}</Button>
          }
        />
      )}

      {!info && latest && (
        <section className="panel mt-4 rounded-[16px] p-5">
          <div className="text-[13px] text-[var(--text-mute)]">{T('Последний релиз GitHub')}</div>
          <h2 className="mt-1 text-[20px] font-medium">{latest.releaseName || latest.version}</h2>
          <p className="mt-2 text-[13px] text-[var(--text-dim)]">{releaseSummary(latest.notes)}</p>
          {latest.releaseUrl && <Button variant="ghost" size="sm" onClick={() => void shellApi.open(latest.releaseUrl!)}>{T('Открыть релиз на GitHub')}</Button>}
        </section>
      )}


      {error && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-4 flex items-start gap-3 rounded-[12px] border border-[rgba(var(--accent-rgb),0.28)] bg-[rgba(var(--accent-rgb),0.08)] p-4"
        >
          <TriangleAlert className="mt-px size-4 shrink-0 text-[var(--warn)]" />
          <div className="text-[12.5px] leading-relaxed text-[var(--accent-2)]">{error}</div>
        </motion.div>
      )}


      {checked && !info && !error && (
        <p className="mt-4 text-center text-[12px] text-[var(--text-mute)]">{T('Проверка выполняется раз в несколько часов. Лаунчер ищет обновления сам и покажет баннер, когда появится новая версия.')}</p>
      )}    </div>
  )
}
