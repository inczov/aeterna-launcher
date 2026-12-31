import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Plus, RotateCcw, X } from 'lucide-react'
import clsx from 'clsx'
import { sfx } from '@/lib/sound'

import { T } from '@/lib/t'
export function ImageZoom({
  src,
  alt = '',
  className,
  pixelated = false,
  bare = false,
  children
}: {
  src: string
  alt?: string
  className?: string

  pixelated?: boolean

  bare?: boolean
  children?: ReactNode
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const [scale, setScale] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const overlay = useRef<HTMLDivElement | null>(null)
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)

  const close = (): void => {
    setOpen(false)
    setScale(1)
    setPos({ x: 0, y: 0 })
  }

  const reset = (): void => {
    setScale(1)
    setPos({ x: 0, y: 0 })
  }

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)

    const el = overlay.current
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      setScale((s) => Math.min(8, Math.max(1, s * (e.deltaY < 0 ? 1.18 : 1 / 1.18))))
    }
    el?.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', onKey)
      el?.removeEventListener('wheel', onWheel)
    }
  }, [open])

  return (
    <>
      {bare ? (
        <span
          role="button"
          tabIndex={0}
          title={T('Открыть в приближении')}
          onClick={(e) => {
            e.stopPropagation()
            sfx.click()
            setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              e.stopPropagation()
              sfx.click()
              setOpen(true)
            }
          }}
          className={clsx('inline-flex cursor-zoom-in overflow-hidden', className)}
        >
          {children ?? (
            <img
              src={src}
              alt={alt}
              draggable={false}
              className={pixelated ? '[image-rendering:pixelated]' : undefined}
            />
          )}
        </span>
      ) : (
        <button
          type="button"
          title={T('Открыть в приближении')}
          onClick={() => {
            sfx.click()
            setOpen(true)
          }}
          className={clsx('block cursor-zoom-in overflow-hidden', className)}
        >
          {children ?? (
            <img
              src={src}
              alt={alt}
              draggable={false}
              className={pixelated ? '[image-rendering:pixelated]' : undefined}
            />
          )}
        </button>
      )}

      {open &&
        createPortal(
          <div
            ref={overlay}
            className="fixed inset-0 z-[200] grid place-items-center bg-black/90"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) close()
            }}
          >
            <img
              src={src}
              alt={alt}
              draggable={false}
              onDoubleClick={reset}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y }
              }}
              onPointerMove={(e) => {
                const d = drag.current
                if (!d) return
                setPos({ x: d.ox + (e.clientX - d.x), y: d.oy + (e.clientY - d.y) })
              }}
              onPointerUp={() => {
                drag.current = null
              }}
              onPointerCancel={() => {
                drag.current = null
              }}
              className={clsx(
                'max-h-[86vh] max-w-[92vw] select-none object-contain shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9)]',
                pixelated && '[image-rendering:pixelated]'
              )}
              style={{
                transform: `translate3d(${pos.x}px, ${pos.y}px, 0) scale(${scale})`,
                cursor: scale > 1 ? 'grab' : 'default'
              }}
            />


            <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/60 px-2 py-1.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] backdrop-blur-md">
              <ZoomButton label={T('Отдалить')} onClick={() => setScale((s) => Math.max(1, s / 1.25))}>
                <Minus className="size-4" />
              </ZoomButton>
              <span className="mono w-12 text-center text-[11.5px] text-[var(--text-dim)]">
                {Math.round(scale * 100)}%
              </span>
              <ZoomButton label={T('Приблизить')} onClick={() => setScale((s) => Math.min(8, s * 1.25))}>
                <Plus className="size-4" />
              </ZoomButton>
              <ZoomButton label={T('Как есть')} onClick={reset}>
                <RotateCcw className="size-4" />
              </ZoomButton>
            </div>

            <button
              type="button"
              aria-label={T('Закрыть')}
              onClick={close}
              className="absolute right-5 top-5 grid size-10 place-items-center rounded-full bg-black/60 text-[var(--text-dim)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] backdrop-blur-md transition-colors hover:bg-black/75 hover:text-[var(--text)]"
            >
              <X className="size-5" />
            </button>
          </div>,
          document.body
        )}
    </>
  )
}

function ZoomButton({
  label,
  onClick,
  children
}: {
  label: string
  onClick: () => void
  children: ReactNode
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-full text-[var(--text-dim)] transition-colors hover:bg-white/10 hover:text-[var(--text)]"
    >
      {children}
    </button>
  )
}
