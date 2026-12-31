import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { CheckCircle2, Download, OctagonAlert, X } from 'lucide-react'
import clsx from 'clsx'
import { formatBytes, formatSpeed, gameApi } from '@/lib/api'
import { sfx } from '@/lib/sound'
import { useUi } from '@/store/ui'
import { installTitle, useInstaller } from '@/store/installer'
import { useT } from '@/lib/i18n'

import { T } from '@/lib/t'
export function InstallStrip(): JSX.Element | null {
  const t = useT()
  const progress = useInstaller((s) => s.progress)
  const active = useInstaller((s) => s.active)
  const clear = useInstaller((s) => s.clear)
  const go = useUi((s) => s.go)

  useEffect(() => {
    if (!progress || active) return
    const timer = window.setTimeout(() => useInstaller.getState().clear(), 6000)
    return () => window.clearTimeout(timer)
  }, [progress, active])

  if (!progress) return null

  const percent = Math.round(Math.min(1, Math.max(0, progress.progress)) * 100)
  const failed = progress.phase === 'error'
  const done = progress.phase === 'done'
  const cancelled = progress.phase === 'cancelled'
  const running = active

  const detail = running
    ? progress.file
    : failed
      ? progress.error ?? t('strip.checkConnection')
      : cancelled
        ? t('strip.canRetry')
        : t('strip.canRun')

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="glass-chrome relative z-10 shrink-0 overflow-hidden border-t border-[var(--stroke)]"
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => go('play')}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            go('play')
          }
        }}
        className="flex cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-white/[0.04]"
      >
        <span
          className={clsx(
            'grid size-6 shrink-0 place-items-center rounded-[8px]',
            running && 'bg-[rgba(var(--accent-rgb),0.16)] text-[var(--accent-2)]',
            done && 'bg-[rgba(var(--success-rgb),0.15)] text-[var(--success)]',
            failed && 'bg-[rgba(var(--danger-rgb),0.16)] text-[var(--danger)]',
            cancelled && 'bg-white/[0.06] text-[var(--text-dim)]'
          )}
        >
          {running ? (
            <Download className="size-3.5" />
          ) : failed ? (
            <OctagonAlert className="size-3.5" />
          ) : done ? (
            <CheckCircle2 className="size-3.5" />
          ) : (
            <X className="size-3.5" />
          )}
        </span>

        <div className="min-w-0 grow">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-[12px] font-medium text-[var(--text)]">
              {installTitle(progress)}
            </span>
            {running && (
              <span className="shrink-0 text-[11px] font-medium tabular-nums text-[var(--accent-2)]">
                {percent}%
              </span>
            )}
            {running && progress.totalBytes > 0 && (
              <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-mute)]">{T('{v} из {v2}', { v: formatBytes(progress.downloadedBytes), v2: formatBytes(progress.totalBytes) })}</span>
            )}
            {running && progress.phase === 'loader' && progress.filesTotal > 0 && (
              <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-mute)]">{T('{filesDone} из {filesTotal}', { filesDone: progress.filesDone, filesTotal: progress.filesTotal })}</span>
            )}
            {running && progress.speedBytesPerSecond > 0 && (
              <span className="hidden shrink-0 text-[11px] tabular-nums text-[var(--text-mute)] sm:inline">
                {formatSpeed(progress.speedBytesPerSecond)}
              </span>
            )}
          </div>
          <div className="truncate text-[11px] leading-relaxed text-[var(--text-mute)]">{detail}</div>
        </div>

        {running && progress.phase !== 'loader' ? (
          <button
            type="button"
            onMouseEnter={() => sfx.hover()}
            onClick={(e) => {
              e.stopPropagation()
              sfx.click()
              void gameApi.cancelInstall()
            }}
            className="shrink-0 rounded-[8px] border border-[var(--stroke)] bg-white/[0.04] px-2.5 py-1 text-[11px] text-[var(--text-dim)] transition-colors hover:border-[rgba(var(--danger-rgb),0.5)] hover:text-[var(--danger)]"
          >
            {t('strip.cancel')}
          </button>
        ) : running ? null : (
          <button
            type="button"
            aria-label={t('strip.hide')}
            onMouseEnter={() => sfx.hover()}
            onClick={(e) => {
              e.stopPropagation()
              sfx.click()
              clear()
            }}
            className="grid size-7 shrink-0 place-items-center rounded-[8px] text-[var(--text-mute)] transition-colors hover:bg-white/[0.08] hover:text-[var(--text)]"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      <div className={clsx('h-[3px] w-full', failed ? 'bg-[rgba(var(--danger-rgb),0.2)]' : 'bg-white/[0.06]')}>
        <motion.div
          className={clsx(
            'h-full',
            failed ? 'bg-[var(--danger)]' : done ? 'bg-[var(--success)]' : 'bg-[var(--accent)]'
          )}
          animate={{ width: `${failed || done ? 100 : percent}%` }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        />
      </div>
    </motion.div>
  )
}
