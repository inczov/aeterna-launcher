import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import clsx from 'clsx'
import { useAnchored } from '@/lib/useAnchored'

export function Popover({
  trigger,
  children,
  align = 'left',
  side = 'up',
  width = 320,
  className
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  children: ReactNode | ((close: () => void) => ReactNode)
  align?: 'left' | 'right'

  side?: 'up' | 'down'
  width?: number
  className?: string
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const anchor = useAnchored(ref, open, { align, side, width })

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      const target = e.target as Node
      if (ref.current?.contains(target)) return

      const panels = document.querySelectorAll('[data-portal-popover]')
      for (const panel of Array.from(panels)) {
        if (panel.contains(target)) return
      }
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

  const close = (): void => setOpen(false)

  const panel = (
    <AnimatePresence>
      {open && anchor && (
        <motion.div
          data-portal-popover
          onMouseDown={(e) => e.stopPropagation()}
          onWheel={e => e.stopPropagation()}
          initial={{ opacity: 0, y: side === 'up' ? 8 : -8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: side === 'up' ? 6 : -6, scale: 0.98, transition: { duration: 0.13 } }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: 'fixed',
            left: anchor.left,
            top: anchor.top,
            bottom: anchor.bottom,
            width,
            maxHeight: anchor.maxHeight,
            zIndex: 150
          }}
          className={clsx(
            'glass overflow-hidden rounded-[20px] p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)]',
            className
          )}
        >
          {typeof children === 'function' ? children(close) : children}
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
