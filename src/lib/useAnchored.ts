import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

export interface Anchor {

  left: number

  top?: number

  bottom?: number

  maxHeight: number
}

export interface AnchorOptions {
  align: 'left' | 'right'
  side: 'up' | 'down'
  width: number

  matchWidth?: boolean

  maxWidth?: number

  margin?: number

  gap?: number

  minHeight?: number
}

export function useAnchored(
  ref: RefObject<HTMLElement>,
  open: boolean,
  opts: AnchorOptions
): Anchor | null {
  const { align, side, width, matchWidth, maxWidth, margin = 8, gap = 6, minHeight = 180 } = opts
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const frame = useRef(0)

  const update = useCallback((): void => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()

    const above = rect.top - margin - gap
    const below = window.innerHeight - rect.bottom - margin - gap

    const canUp = above >= minHeight
    const canDown = below >= minHeight
    const openUp = side === 'up' ? canUp || !canDown : !canDown && canUp
    const room = Math.max(120, openUp ? above : below)

    const panelWidth = matchWidth
      ? Math.min(maxWidth ?? rect.width, Math.max(rect.width, width))
      : width

    let left = align === 'right' ? rect.right - panelWidth : rect.left
    left = Math.max(margin, Math.min(left, window.innerWidth - panelWidth - margin))

    setAnchor((prev) => {
      const next: Anchor = {
        left: Math.round(left),
        top: openUp ? undefined : Math.round(rect.bottom + gap),
        bottom: openUp ? Math.round(window.innerHeight - rect.top + gap) : undefined,
        maxHeight: Math.round(Math.min(420, room))
      }

      if (
        prev &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.bottom === next.bottom &&
        prev.maxHeight === next.maxHeight
      ) {
        return prev
      }
      return next
    })
  }, [ref, align, side, width, matchWidth, maxWidth, margin, gap, minHeight])

  useLayoutEffect(() => {
    if (open) update()
  }, [open, update])

  useLayoutEffect(() => {
    if (!open) return
    const onScroll = (): void => {
      cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(update)
    }
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame.current)
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open, update])

  return anchor
}
