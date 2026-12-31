import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import clsx from 'clsx'
import { sfx } from '@/lib/sound'
import { useAnchored } from '@/lib/useAnchored'
import { Spark } from '@/components/Logo'

export interface MenuItem {
  key: string
  label: ReactNode
  icon?: ReactNode

  trailing?: ReactNode
  onSelect: () => void
  active?: boolean
  danger?: boolean
  separatorBefore?: boolean
}

export function Menu({
  trigger,
  items,
  align = 'right',
  side = 'up',
  width = 240
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  items: MenuItem[]
  align?: 'left' | 'right'

  side?: 'up' | 'down'
  width?: number
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const anchor = useAnchored(ref, open, { align, side, width })

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      const target = e.target as Node
      if (ref.current?.contains(target)) return
      if (document.querySelector('[data-portal-menu]')?.contains(target)) return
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

  const panel = (
    <AnimatePresence>
      {open && anchor && (
        <motion.div
          data-portal-menu
          initial={{ opacity: 0, y: side === 'up' ? 8 : -8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: side === 'up' ? 6 : -6, transition: { duration: 0.13 } }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: 'fixed',
            left: anchor.left,
            top: anchor.top,
            bottom: anchor.bottom,
            width,
            zIndex: 150
          }}
          className="glass overflow-hidden rounded-[20px] p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)]"
        >
          {items.map((item) => (
            <div key={item.key}>
              {item.separatorBefore && <div className="my-1.5 h-px bg-[var(--stroke)]" />}
              <motion.button
      data-no-global-motion
                type="button"
                whileHover={{ x: 3, scale: 1.01 }}
                whileTap={{ scale: 0.97 }}
                onMouseEnter={() => sfx.hover()}
                onClick={(e) => {

                  e.stopPropagation()
                  sfx.click()
                  item.onSelect()
                  setOpen(false)
                }}
                className={clsx(
                  'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13px] transition-colors',
                  item.danger
                    ? 'text-[var(--danger)] hover:bg-[rgba(var(--danger-rgb),0.14)]'
                    : 'text-[var(--text-dim)] hover:bg-white/8'
                )}
              >
                {item.icon && <span className="text-[var(--text-mute)]">{item.icon}</span>}
                <span className="grow truncate">{item.label}</span>
                {item.trailing && <span className="shrink-0 text-[var(--text-mute)]">{item.trailing}</span>}

                {item.active && <Spark size={9} className="shrink-0" />}
              </motion.button>
            </div>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {typeof document !== 'undefined' && createPortal(panel, document.body)}
    </div>
  )
}
