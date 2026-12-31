import { motion } from 'framer-motion'
import { CloudDownload, RotateCw, Sparkles } from 'lucide-react'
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
  const percent = useUpdates((s) => s.percent)
  const go = useUi((s) => s.go)

  if (!info) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: -10, height: 0 }}
      animate={{ opacity: 1, y: 0, height: 'auto' }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="panel relative isolate overflow-hidden rounded-[16px]"
    >
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-white/8 text-[var(--text-dim)]"
          style={{ boxShadow: 'inset 0 0 0 1px var(--stroke)' }}
        >
          {downloaded ? (
            <RotateCw className="size-4" />
          ) : downloading ? (
            <CloudDownload className="size-4" />
          ) : (
            <Sparkles className="size-4" />
          )}
        </span>

        <div className="min-w-0 grow">
          <div className="text-[13.5px] font-medium text-[var(--text)]">{T('Доступна новая версия лаунчера!')}{info.releaseName && (
              <span className="ml-1.5 font-normal text-[var(--text-dim)]">{info.releaseName}</span>
            )}
          </div>
          <div className="mt-0.5 truncate text-[12px] text-[var(--text-dim)]">
            {downloading
              ? T('Скачиваем обновление… {percent}%', { percent })
              : downloaded
                ? T('Обновление скачано - осталось перезапустить лаунчер')
                : releaseSummary(info.notes) || T('Доступно обновление')}
          </div>
        </div>

        <Button
          variant={downloaded ? 'primary' : 'soft'}
          size="sm"
          className="shrink-0"
          icon={<CloudDownload className="size-4" />}
          onClick={() => {
            sfx.click()
            go('updates')
          }}
        >
          {downloaded ? T('Перезапустить') : downloading ? T('Скачиваем…') : T('Установить')}
        </Button>
      </div>


      {downloading && (
        <div className="h-[3px] overflow-hidden bg-white/8">
          <motion.div
            className="h-full"
            style={{ background: 'rgba(var(--accent-rgb), 0.7)' }}
            animate={{ width: `${percent}%` }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />
        </div>
      )}
    </motion.div>
  )
}
