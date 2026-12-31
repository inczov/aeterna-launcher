

const SELECTOR = 'button, [role="button"], a[href], .card-hover, [data-motion]'
const HOVER_EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const PRESS_EASE = 'cubic-bezier(0.2, 0.75, 0.25, 1)'
const hovered = new WeakSet<Element>()
const activePointers = new Map<number, Element>()
const running = new WeakMap<Element, Animation>()

function target(e: Event): HTMLElement | null {
  const node = e.target as Element | null
  const el = node?.closest?.(SELECTOR) as HTMLElement | null
  if (!el || el.matches(':disabled,[aria-disabled="true"]')) return null
  if (el.closest('[data-no-global-motion], .anim-none')) return null
  return el
}

function currentScale(el: HTMLElement): string {
  const value = getComputedStyle(el).getPropertyValue('scale')
  return !value || value === 'none' ? '1' : value
}

function animate(el: HTMLElement, frames: Keyframe[], duration: number, easing: string): void {
  running.get(el)?.cancel()
  const animation = el.animate?.(frames, { duration, easing, fill: 'both' })
  if (!animation) return
  running.set(el, animation)
  animation.onfinish = () => {
    if (running.get(el) !== animation) return
    animation.cancel()
    running.delete(el)
  }
}

function enter(el: HTMLElement): void {
  if (hovered.has(el)) return
  hovered.add(el)
  animate(el, [{ scale: currentScale(el) }, { scale: '1.018' }], 190, HOVER_EASE)
}

function leave(el: HTMLElement): void {
  if (!hovered.has(el)) return
  hovered.delete(el)
  animate(el, [{ scale: currentScale(el) }, { scale: '1' }], 170, HOVER_EASE)
}

export function installGlobalMotion(): () => void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return () => undefined
  }

  const over = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    const el = target(e)
    if (!el) return
    const from = e.relatedTarget as Node | null
    if (from && el.contains(from)) return
    enter(el)
  }

  const out = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    const el = target(e)
    if (!el) return
    const to = e.relatedTarget as Node | null
    if (to && el.contains(to)) return
    leave(el)
  }

  const down = (e: PointerEvent): void => {
    const el = target(e)
    if (!el) return
    activePointers.set(e.pointerId, el)
    animate(el, [{ scale: currentScale(el) }, { scale: '0.975' }], 90, PRESS_EASE)
  }

  const up = (e: PointerEvent): void => {
    const el = activePointers.get(e.pointerId) as HTMLElement | undefined
    if (!el) return
    activePointers.delete(e.pointerId)
    animate(
      el,
      [{ scale: '0.975' }, { scale: hovered.has(el) ? '1.018' : '1' }],
      180,
      HOVER_EASE
    )
  }

  document.addEventListener('pointerover', over, true)
  document.addEventListener('pointerout', out, true)
  document.addEventListener('pointerdown', down, true)
  document.addEventListener('pointerup', up, true)
  document.addEventListener('pointercancel', up, true)

  return () => {
    document.removeEventListener('pointerover', over, true)
    document.removeEventListener('pointerout', out, true)
    document.removeEventListener('pointerdown', down, true)
    document.removeEventListener('pointerup', up, true)
    document.removeEventListener('pointercancel', up, true)
    activePointers.clear()
  }
}
