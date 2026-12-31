import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { sfx } from './sound'
import { useSettings } from '@/store/settings'

import { T } from '@/lib/t'
export function useHoverSound(): (e: MouseEvent) => void {
  const sounds = useSettings((s) => s.sounds)
  return useCallback(() => sfx.hover(), [sounds])
}

export function useInterval(callback: () => void, delay: number | null): void {
  const saved = useRef(callback)
  useEffect(() => {
    saved.current = callback
  }, [callback])

  useEffect(() => {
    if (delay === null) return
    const id = window.setInterval(() => saved.current(), delay)
    return () => window.clearInterval(id)
  }, [delay])
}

export function timeAgo(ts: number): string {
  const diff = Date.now() - ts
  const min = Math.floor(diff / 60000)
  if (min < 1) return T('только что')
  if (min < 60) return T('{min} мин назад', { min })
  const h = Math.floor(min / 60)
  if (h < 24) return T('{h} ч назад', { h })
  const d = Math.floor(h / 24)
  return T('{d} дн назад', { d })
}


export function usePing(): number {
  const [ping, setPing] = useState(24)
  useEffect(() => {
    const id = window.setInterval(() => {
      setPing(Math.max(8, Math.round(18 + Math.random() * 22)))
    }, 4200)
    return () => window.clearInterval(id)
  }, [])
  return ping
}


export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}


export function useMaximized(): boolean {
  const [max, setMax] = useState(false)
  useEffect(() => {
    const api = window.aeterna?.window
    if (!api) return
    void api.isMaximized().then(setMax)
    const onResize = (): void => void api.isMaximized().then(setMax)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return max
}


export function useDebounced<T>(value: T, delay = 200): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [value, delay])
  return debounced
}