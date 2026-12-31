import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, Download, Search } from 'lucide-react'
import clsx from 'clsx'
import { formatDate } from '@/lib/api'
import { sfx } from '@/lib/sound'
import { useAnchored } from '@/lib/useAnchored'
import type { McVersion } from '@/types'

import { T } from '@/lib/t'
interface Props {
  versions: McVersion[]
  selected: string
  onSelect: (id: string) => void
  loading?: boolean
}

const TYPE_LABEL: Record<string, string> = {
  release: T('Релиз'),
  snapshot: T('Снапшот'),
  old_beta: 'Beta',
  old_alpha: 'Alpha'
}

export function VersionPicker({
  versions,
  selected,
  onSelect,
  loading = false
}: Props): JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const anchor = useAnchored(triggerRef, open, {
    align: 'left',
    side: 'down',
    width: 420,
    matchWidth: true,
    maxWidth: 560,
    minHeight: 240
  })

  useEffect(() => {
    if (!open) return

    const onDown = (e: MouseEvent): void => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      setOpen(false)
    }

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q
      ? versions.filter((v) => v.id.toLowerCase().includes(q))
      : versions

    const installed = filtered.filter((v) => v.installed)
    const rest = filtered.filter((v) => !v.installed)
    const releases = rest.filter((v) => v.type === 'release')
    const snapshots = rest.filter((v) => v.type === 'snapshot')

    return { installed, releases, snapshots }
  }, [versions, query])

  const current = useMemo(() => versions.find((v) => v.id === selected), [versions, selected])
  const totalShown = groups.installed.length + groups.releases.length + groups.snapshots.length

  const pick = useCallback(
    (id: string): void => {
      onSelect(id)
      setOpen(false)
    },
    [onSelect]
  )

  const panel = (
    <AnimatePresence>
      {open && anchor && (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.99, transition: { duration: 0.12 } }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: 'fixed',
            left: anchor.left,
            top: anchor.top,
            width: Math.min(560, Math.max(420, triggerRef.current?.getBoundingClientRect().width ?? 420)),
            maxHeight: anchor.maxHeight,

            zIndex: 150
          }}
          className="glass flex flex-col overflow-hidden rounded-[20px]"
        >
          <div className="border-b border-[var(--stroke)] p-2">
            <div className="flex h-9 items-center gap-2 rounded-[10px] bg-white/5 px-3">
              <Search className="size-3.5 text-[var(--text-mute)]" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setOpen(false)
                }}
                placeholder={T('Поиск версии, например 1.21…')}
                className="w-full bg-transparent text-[13px] text-[var(--text)] placeholder:text-[var(--text-mute)] outline-none"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
            {totalShown === 0 && (
              <div className="px-3 py-6 text-center text-[12px] text-[var(--text-mute)]">{T('Ничего не найдено')}</div>
            )}

            {groups.installed.length > 0 && (
              <Group title={T('Установленные')}>
                {groups.installed.map((v) => (
                  <VersionRow key={v.id} version={v} selected={selected} onSelect={pick} />
                ))}
              </Group>
            )}

            {groups.releases.length > 0 && (
              <Group title={T('Релизы')}>
                {groups.releases.map((v) => (
                  <VersionRow key={v.id} version={v} selected={selected} onSelect={pick} />
                ))}
              </Group>
            )}

            {groups.snapshots.length > 0 && (
              <Group title={T('Снапшоты')}>
                {groups.snapshots.map((v) => (
                  <VersionRow key={v.id} version={v} selected={selected} onSelect={pick} />
                ))}
              </Group>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div className="relative">
      <motion.button
      data-no-global-motion
        ref={triggerRef}
        type="button"
        whileHover={{ y: -1, scale: 1.008 }}
        whileTap={{ scale: 0.985 }}
        onMouseEnter={() => sfx.hover()}
        onClick={() => {
          sfx.click()
          setOpen((v) => !v)
        }}
        className={clsx(
          'flex h-11 w-full items-center gap-2.5 rounded-[12px] px-3.5 text-left transition-colors',
          open
            ? 'bg-white/9 shadow-[0_0_0_1px_rgba(var(--accent-rgb),0.5)]'
            : 'bg-white/5 hover:bg-white/8'
        )}
      >
        <Download className={clsx('size-4 shrink-0', current?.installed ? 'text-[var(--success)]' : 'text-[var(--text-dim)]')} />
        <span className="grow truncate text-[13.5px] font-medium text-[var(--text)]">
          {loading ? T('Загружаем список версий…') : selected || T('Выбери версию Minecraft')}
        </span>
        {current && current.type !== 'old_beta' && current.type !== 'old_alpha' && (
          <span
            className={clsx(
              'shrink-0 rounded-[6px] px-1.5 py-[2px] text-[10.5px] font-medium',
              current.type === 'release'
                ? 'bg-[rgba(var(--success-rgb),0.14)] text-[var(--success)]'
                : 'bg-white/8 text-[var(--text-dim)]'
            )}
          >
            {TYPE_LABEL[current.type] ?? current.type}
          </span>
        )}
        {current?.installed && <Check className="size-4 shrink-0 text-[var(--success)]" />}
        <ChevronDown
          className={clsx('size-4 shrink-0 text-[var(--text-mute)] transition-transform', open && 'rotate-180')}
        />
      </motion.button>

      {typeof document !== 'undefined' && createPortal(panel, document.body)}
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <div className="mb-1">
      <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium text-[var(--text-mute)]">
        {title}
      </div>
      {children}
    </div>
  )
}

const VersionRow = memo(function VersionRow({
  version,
  selected,
  onSelect
}: {
  version: McVersion
  selected: string
  onSelect: (id: string) => void
}): JSX.Element {
  const active = version.id === selected

  return (
    <button
      type="button"
      onMouseEnter={() => sfx.hover()}
      onClick={() => {
        sfx.click()
        onSelect(version.id)
        const el = document.activeElement as HTMLElement | null
        el?.blur()
      }}
      className={clsx(
        'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors',
        active ? 'bg-white/10' : 'hover:bg-white/6'
      )}
    >
      <span
        className={clsx(
          'size-1.5 shrink-0 rounded-full',
          version.installed ? 'bg-[var(--success)]' : 'bg-[var(--text-mute)]'
        )}
      />
      <span className={clsx('grow truncate text-[13px]', active ? 'font-medium text-[var(--text)]' : 'text-[var(--text-dim)]')}>
        {version.id}
      </span>
      <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-mute)]">{formatDate(version.releaseTime)}</span>
      {active && <Check className="size-3.5 shrink-0 text-[var(--accent-2)]" />}
    </button>
  )
})
