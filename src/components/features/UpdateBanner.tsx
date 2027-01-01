import { motion } from 'framer-motion'
import { ArrowRight, CloudDownload, RotateCw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useUpdates } from '@/store/updates'
import { useUi } from '@/store/ui'
import { sfx } from '@/lib/sound'
import { releaseSummary } from '@/lib/release'

import { T } from '@/lib/t'
export function UpdateBanner(): JSX.Element | null {
  const info = useUpdates((s) => s.info)
  const downloading = useUpdates((s) => s.downloading)
  const downloaded = useUpdates((s) => s.downloaded)
  const installing = useUpdates((s) => s.installing)
  const percent = useUpdates((s) => s.percent)
  const download = useUpdates((s) => s.download)
  const install = useUpdates((s) => s.install)
  const go = useUi((s) => s.go)

  if (!info) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: -10, height: 0 }}
      animate={{ opacity: 1, y: 0, height: 'auto' }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="relative isolate mx-4 mt-3 shrink-0 overflow-hidden rounded-[16px] border border-[rgba(var(--accent-rgb),0.55)] bg-[rgba(var(--accent-rgb),0.12)] shadow-[0_0_32px_rgba(var(--accent-rgb),0.16)]"
    >
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[rgba(var(--accent-rgb),0.22)] text-[var(--text)]">
          {downloaded ? <RotateCw className="size-5" /> : <Sparkles className="size-5" />}
        </span>

        <div className="min-w-0 grow">
          <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-[var(--text)]">
            <span>{T('Доступна новая версия лаунчера!')}</span>
            <span className="rounded-full bg-[rgba(var(--accent-rgb),0.24)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)]">
              {info.releaseName || info.version}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[12px] text-[var(--text-dim)]">
            {downloading
              ? T('Скачиваем обновление… {percent}%', { percent })
              : installing
                ? T('Устанавливаем обновление…')
                : downloaded
                  ? T('Обновление скачано - нажмите «Перезапустить и обновить»')
                  : releaseSummary(info.notes) || T('Доступно обновление')}
          </div>
        </div>

        {installing ? (
          <Button variant="soft" size="sm" className="shrink-0" disabled icon={<CloudDownload className="size-4" />}>
            {T('Устанавливаем обновление…')}
          </Button>
        ) : downloaded ? (
          <Button
            variant="primary"
            size="sm"
            className="shrink-0"
            icon={<RotateCw className="size-4" />}
            onClick={() => {
              sfx.click()
              void install()
            }}
          >{T('Перезапустить и обновить')}</Button>
        ) : downloading ? (
          <Button variant="soft" size="sm" className="shrink-0" disabled icon={<CloudDownload className="size-4" />}>
            {T('Скачиваем… {percent}%', { percent })}
          </Button>
        ) : (
          <Button
            variant="primary"
            size="sm"
            className="shrink-0"
            icon={<CloudDownload className="size-4" />}
            onClick={() => {
              sfx.click()
              void download()
            }}
          >{T('Обновить')}</Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          className="shrink-0"
          icon={<ArrowRight className="size-4" />}
          onClick={() => {
            sfx.click()
            go('updates')
          }}
        >{T('Подробнее')}</Button>
      </div>

      {downloading && (
        <div className="h-[3px] overflow-hidden bg-white/8">
          <motion.div
            className="h-full"
            style={{ background: 'rgba(var(--accent-rgb), 0.8)' }}
            animate={{ width: `${percent}%` }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />
        </div>
      )}
    </motion.div>
  )
}
