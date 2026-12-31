import { T, currentLang, locale } from '@/lib/t'


export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-'
  const n = Math.max(0, Math.floor(value))
  if (n < 1000) return String(n)
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(n < 10_000_000 ? 1 : 0)}M`
  return `${(n / 1_000_000_000).toFixed(1)}B`
}


export function formatExact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-'
  return Math.floor(value).toLocaleString(locale())
}


export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '-'
  const then = new Date(iso).getTime()
  if (!Number.isFinite(then)) return '-'

  const diff = Date.now() - then
  if (diff < 0) return T('только что')

  const en = currentLang() === 'en'
  const ago = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many} ago`

  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return T('только что')
  if (minutes < 60) return T('{minutes} мин назад', { minutes })

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return T('{hours} ч назад', { hours })

  const days = Math.floor(hours / 24)
  if (days === 1) return T('вчера')
  if (en) {
    if (days < 7) return ago(days, 'day', 'days')
    if (days < 31) return ago(Math.floor(days / 7), 'week', 'weeks')
    if (days < 365) return ago(Math.floor(days / 30), 'month', 'months')
    return ago(Math.floor(days / 365), 'year', 'years')
  }
  if (days < 7) return T('{days} {v} назад', { days, v: days === 2 || days === 3 || days === 4 ? T('дня') : T('дней') })
  if (days < 31) {
    const weeks = Math.floor(days / 7)
    return T('{weeks} {v} назад', { weeks, v: weeks === 1 ? T('неделю') : weeks < 5 ? T('недели') : T('недель') })
  }
  if (days < 365) {
    const months = Math.floor(days / 30)
    return T('{months} {v} назад', { months, v: months === 1 ? T('месяц') : months < 5 ? T('месяца') : T('месяцев') })
  }
  const years = Math.floor(days / 365)
  return T('{years} {v} назад', { years, v: years === 1 ? T('год') : years < 5 ? T('года') : T('лет') })
}


export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return '-'
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })
}


export function plural(count: number, forms: [string, string, string]): string {

  if (currentLang() === 'en') return Math.abs(Math.floor(count)) === 1 ? forms[0] : forms[2]
  const n = Math.abs(Math.floor(count)) % 100
  const last = n % 10
  if (n > 10 && n < 20) return forms[2]
  if (last > 1 && last < 5) return forms[1]
  if (last === 1) return forms[0]
  return forms[2]
}


export function pluralize(count: number, forms: [string, string, string]): string {
  return `${count} ${plural(count, forms)}`
}
