import { useEffect, useRef, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import clsx from 'clsx'
import { sfx } from '@/lib/sound'
import { IconButton } from './Button'

import { T } from '@/lib/t'
const openModals: symbol[] = []

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 460
}: {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  width?: number
}): JSX.Element {
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open) return
    const id = Symbol()
    openModals.push(id)
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || openModals[openModals.length - 1] !== id) return
      event.preventDefault()
      event.stopPropagation()
      closeRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      const index = openModals.indexOf(id)
      if (index >= 0) openModals.splice(index, 1)
    }
  }, [open])
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] grid place-items-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            className="absolute inset-0 bg-black/80 backdrop-blur-[2px]"
            onClick={() => {
              sfx.close()
              onClose()
            }}
          />
          <motion.div
            className={clsx(
              'glass relative w-full overflow-hidden rounded-[22px] shadow-[0_40px_100px_-30px_rgba(0,0,0,0.9)]'
            )}
            style={{ maxWidth: width }}
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 6, transition: { duration: 0.14 } }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {(title || description) && (
              <div className="flex items-start gap-4 px-6 pb-4 pt-6">
                <div className="grow">
                  {title && <div className="h2">{title}</div>}
                  {description && (
                    <div className="mt-1 text-[13px] leading-relaxed text-[var(--text-dim)]">
                      {description}
                    </div>
                  )}
                </div>
                <IconButton label={T('Закрыть')} onClick={onClose} className="-mr-1.5 -mt-1">
                  <X className="size-4" />
                </IconButton>
              </div>
            )}

            <div className={clsx(!title && 'pt-6')}>{children}</div>

            {footer && (
              <div className="flex items-center justify-end gap-2.5 border-t border-[var(--stroke)] px-6 py-4">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
