import { T, currentLang, locale } from '@/lib/t'


const relativeFormat = (): Intl.RelativeTimeFormat =>
  new Intl.RelativeTimeFormat(currentLang() === 'en' ? 'en' : 'ru', { numeric: 'always' })

const UNIT_MS = {
  second: 1000,
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
  week: 604_800_000,
  month: 2_592_000_000,
  year: 31_536_000_000
} as const

type Unit = keyof typeof UNIT_MS

export function relativeTime(iso: string | number, now = Date.now()): string {
  const at = typeof iso === 'number' ? iso : Date.parse(iso)
  if (!Number.isFinite(at)) return ''

  const diff = at - now
  const abs = Math.abs(diff)

  if (abs < 45_000) return T('только что')

  let unit: Unit = 'second'
  if (abs >= UNIT_MS.year) unit = 'year'
  else if (abs >= UNIT_MS.month) unit = 'month'
  else if (abs >= UNIT_MS.week) unit = 'week'
  else if (abs >= UNIT_MS.day) unit = 'day'
  else if (abs >= UNIT_MS.hour) unit = 'hour'
  else if (abs >= UNIT_MS.minute) unit = 'minute'

  const value = Math.round(diff / UNIT_MS[unit])
  return relativeFormat().format(value, unit)
}

export function isFresh(iso: string | number, now = Date.now()): boolean {
  const at = typeof iso === 'number' ? iso : Date.parse(iso)
  if (!Number.isFinite(at)) return false
  return now - at < UNIT_MS.day
}

export function exactDate(iso: string | number): string {
  const at = typeof iso === 'number' ? iso : Date.parse(iso)
  if (!Number.isFinite(at)) return ''

  return new Intl.DateTimeFormat(locale(), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(at))
}
