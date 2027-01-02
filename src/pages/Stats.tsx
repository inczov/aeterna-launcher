import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronDown,
  Clock3,
  Download,
  Flame,
  ImageDown,
  Layers,
  Sparkles,
  Timer,
  Trophy
} from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/Button'
import { gameApi } from '@/lib/api'
import { T, locale } from '@/lib/t'
import { pluralize } from '@/lib/format'
import { useUi } from '@/store/ui'
import '@/styles/stats.css'

export type PlaytimeRecord = {
  day: string
  minutes: number
  buildId?: string
  sessions?: number
}

export type PlaytimeData = {
  totalMinutes: number
  days: PlaytimeRecord[]
  weekdayHours: number[][]
  streak: number
  bestStreak: number
  builds: { id: string; name: string; minutes: number }[]
}

type Period = 7 | 30 | 90 | 365 | 0
type Metric = 'minutes' | 'sessions'
type ChartMode = 'bars' | 'lines'
type DayAgg = { minutes: number; sessions: number }
type ChartPoint = DayAgg & { day: string; date: Date }
type CalCell = DayAgg & { day: string; date: Date }
type HoverInfo = { left: number; top: number; date: string; value: string }

const EMPTY_DATA: PlaytimeData = {
  totalMinutes: 0,
  days: [],
  weekdayHours: [],
  streak: 0,
  bestStreak: 0,
  builds: []
}

const PERIODS: Period[] = [7, 30, 90, 365, 0]
const CHART_W = 960
const CHART_H = 240
const PAD = { left: 50, right: 14, top: 16, bottom: 30 }
const PLOT_W = CHART_W - PAD.left - PAD.right
const PLOT_H = CHART_H - PAD.top - PAD.bottom

const dayWords = (): [string, string, string] => [T('день'), T('дня'), T('дней')]
const sessionWords = (): [string, string, string] => [T('сессия'), T('сессии'), T('сессий')]

function dayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function fromDayKey(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null
  const date = new Date(`${key}T12:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

function todayNoon(): Date {
  const now = new Date()
  now.setHours(12, 0, 0, 0)
  return now
}

function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return T('{m} мин', { m })
  if (m === 0) return T('{h} ч', { h })
  return T('{h} ч {m} мин', { h, m })
}

function formatCompact(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  if (total === 0) return '–'
  if (total < 60) return T('{m} мин', { m: total })
  const h = Math.round(total / 60)
  return T('{h} ч', { h })
}

function periodLabel(period: Period): string {
  return period === 0 ? T('всё время') : T('{n} дней', { n: period })
}

function aggregate(records: PlaytimeRecord[], buildId: string): Map<string, DayAgg> {
  const map = new Map<string, DayAgg>()
  for (const record of records) {
    if (buildId !== 'all' && record.buildId !== buildId) continue
    const minutes = Math.max(0, Number(record.minutes) || 0)
    const sessions = Math.max(0, Number(record.sessions ?? (minutes > 0 ? 1 : 0)) || 0)
    const current = map.get(record.day) ?? { minutes: 0, sessions: 0 }
    current.minutes += minutes
    current.sessions += sessions
    map.set(record.day, current)
  }
  return map
}

function isActive(agg: DayAgg): boolean {
  return agg.minutes > 0 || agg.sessions > 0
}

function streaks(map: Map<string, DayAgg>): { current: number; best: number } {
  const active = [...map.entries()]
    .filter(([, agg]) => isActive(agg))
    .sort((a, b) => a[0].localeCompare(b[0]))

  let best = 0
  let run = 0
  let previous: Date | null = null
  for (const [key] of active) {
    const date = fromDayKey(key)
    if (!date) continue
    const diff = previous ? Math.round((date.getTime() - previous.getTime()) / 86400000) : 0
    run = diff === 1 ? run + 1 : 1
    best = Math.max(best, run)
    previous = date
  }

  let current = 0
  const cursor = todayNoon()
  if (!map.has(dayKey(cursor)) || !isActive(map.get(dayKey(cursor)) as DayAgg)) {
    cursor.setDate(cursor.getDate() - 1)
  }
  while (true) {
    const agg = map.get(dayKey(cursor))
    if (!agg || !isActive(agg)) break
    current += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return { current, best }
}

function buildSeries(map: Map<string, DayAgg>, period: Period): ChartPoint[] {
  const today = todayNoon()
  let start: Date
  if (period > 0) {
    start = new Date(today)
    start.setDate(start.getDate() - (period - 1))
  } else {
    const keys = [...map.keys()].sort()
    start = keys.length ? fromDayKey(keys[0]) ?? today : today
    if (!keys.length) start.setDate(start.getDate() - 29)
  }

  const points: ChartPoint[] = []
  const cursor = new Date(start)
  let guard = 0
  while (cursor <= today && guard < 4000) {
    const key = dayKey(cursor)
    const agg = map.get(key) ?? { minutes: 0, sessions: 0 }
    points.push({ day: key, date: new Date(cursor), minutes: agg.minutes, sessions: agg.sessions })
    cursor.setDate(cursor.getDate() + 1)
    guard += 1
  }
  return points
}

function heatLevel(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0
  const ratio = value / max
  if (ratio < 0.2) return 1
  if (ratio < 0.45) return 2
  if (ratio < 0.75) return 3
  return 4
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function cssVar(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

function drawYearCard(params: {
  year: number
  totalMinutes: number
  activeDays: number
  sessions: number
  bestStreak: number
  topBuild: string | null
  months: number[]
  monthLabels: string[]
  weekdayHours: number[][]
}): string {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 675
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const bg = cssVar('--bg', '#080808')
  const panel = cssVar('--panel-strong', '#141414')
  const text = cssVar('--text', '#ffffff')
  const dim = cssVar('--text-dim', '#b8b8b8')
  const accent = cssVar('--accent', '#ffffff')
  const rgb = cssVar('--accent-rgb', '255, 255, 255')
  const font = "Inter, 'Segoe UI', system-ui, sans-serif"

  ctx.fillStyle = bg
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const glow = ctx.createRadialGradient(1010, 90, 20, 1010, 90, 620)
  glow.addColorStop(0, `rgba(${rgb}, 0.24)`)
  glow.addColorStop(1, `rgba(${rgb}, 0)`)
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.strokeStyle = `rgba(${rgb}, 0.18)`
  ctx.lineWidth = 1
  roundedRect(ctx, 28, 28, 1144, 619, 24)
  ctx.stroke()

  ctx.fillStyle = dim
  ctx.font = `500 14px ${font}`
  ctx.fillText('AETERNA', 64, 82)

  ctx.fillStyle = text
  ctx.font = `500 44px ${font}`
  ctx.fillText(T('Итоги года {year}', { year: params.year }), 64, 140)

  ctx.fillStyle = dim
  ctx.font = `400 14px ${font}`
  ctx.fillText(T('Всего в игре'), 64, 196)

  ctx.fillStyle = accent
  ctx.font = `500 68px ${font}`
  ctx.fillText(formatDuration(params.totalMinutes), 64, 272)

  const stats: { label: string; value: string }[] = [
    {
      label: T('Активных дней'),
      value: pluralize(params.activeDays, dayWords())
    },
    {
      label: T('Сессий'),
      value: String(params.sessions)
    },
    {
      label: T('Лучшая серия'),
      value: pluralize(params.bestStreak, dayWords())
    },
    {
      label: T('Любимая сборка'),
      value: params.topBuild ?? '–'
    }
  ]

  stats.forEach((stat, i) => {
    const x = 64 + i * 268
    const y = 318
    ctx.fillStyle = panel
    roundedRect(ctx, x, y, 250, 96, 14)
    ctx.fill()
    ctx.strokeStyle = `rgba(${rgb}, 0.14)`
    roundedRect(ctx, x, y, 250, 96, 14)
    ctx.stroke()

    ctx.fillStyle = dim
    ctx.font = `400 13px ${font}`
    ctx.fillText(stat.label, x + 18, y + 32)

    ctx.fillStyle = text
    ctx.font = `500 21px ${font}`
    let value = stat.value
    while (value.length > 20 && value.endsWith('…') === false) value = `${value.slice(0, 19)}…`
    ctx.fillText(value, x + 18, y + 68)
  })

  ctx.fillStyle = dim
  ctx.font = `400 13px ${font}`
  ctx.fillText(T('По месяцам'), 64, 462)

  const monthMax = Math.max(1, ...params.months)
  const barArea = 1072
  const slot = barArea / 12
  const barW = slot * 0.56
  const baseY = 574
  const maxH = 88

  params.months.forEach((minutes, i) => {
    const x = 64 + i * slot + (slot - barW) / 2
    const h = Math.max(minutes > 0 ? 3 : 0, (minutes / monthMax) * maxH)
    ctx.fillStyle = `rgba(${rgb}, ${minutes > 0 ? 0.85 : 0.12})`
    roundedRect(ctx, x, baseY - h, barW, Math.max(h, 2), 4)
    ctx.fill()

    ctx.fillStyle = dim
    ctx.font = `400 11px ${font}`
    const label = params.monthLabels[i] ?? ''
    const labelW = ctx.measureText(label).width
    ctx.fillText(label, x + (barW - labelW) / 2, baseY + 20)
  })

  const matrix = params.weekdayHours
  const hourMax = Math.max(0, ...matrix.flat())
  const miniX = 64
  const miniY = 612
  const cellW = 21
  const cellH = 5

  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      const value = matrix[d]?.[h] ?? 0
      ctx.fillStyle = `rgba(${rgb}, ${value > 0 && hourMax > 0 ? 0.15 + 0.85 * (value / hourMax) : 0.07})`
      ctx.fillRect(miniX + h * (cellW + 1), miniY + d * (cellH + 1), cellW, cellH)
    }
  }

  ctx.fillStyle = dim
  ctx.font = `400 12px ${font}`
  ctx.fillText(T('Aeterna · {year}', { year: params.year }), 990, 630)

  return canvas.toDataURL('image/png')
}

export function Stats({ data }: { data?: PlaytimeData }): JSX.Element {
  const toast = useUi((s) => s.toast)
  const loc = locale()

  const [fetched, setFetched] = useState<PlaytimeData | null>(data ?? null)
  const [loading, setLoading] = useState(!data)
  const [period, setPeriod] = useState<Period>(30)
  const [buildId, setBuildId] = useState('all')
  const [metric, setMetric] = useState<Metric>('minutes')
  const [mode, setMode] = useState<ChartMode>('bars')
  const [hover, setHover] = useState<number | null>(null)
  const [calHover, setCalHover] = useState<string | null>(null)
  const [hourHover, setHourHover] = useState<string | null>(null)

  useEffect(() => {
    if (data) {
      setFetched(data)
      setLoading(false)
      return
    }
    let alive = true
    setLoading(true)
    const request = (
      gameApi as typeof gameApi & { playtime: () => Promise<PlaytimeData> }
    ).playtime()
    void request
      .then((reply) => {
        if (alive) setFetched(reply ?? EMPTY_DATA)
      })
      .catch(() => {
        if (alive) setFetched(EMPTY_DATA)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [data])

  const source = data ?? fetched ?? EMPTY_DATA

  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }),
    [loc]
  )
  const fullDateFmt = useMemo(
    () => new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric' }),
    [loc]
  )
  const monthFmt = useMemo(() => new Intl.DateTimeFormat(loc, { month: 'short' }), [loc])
  const weekdayFmt = useMemo(() => new Intl.DateTimeFormat(loc, { weekday: 'short' }), [loc])

  const weekdayNames = useMemo(() => {
    const capitalize = (s: string): string => s.replace(/^./, (c) => c.toUpperCase())
    return Array.from({ length: 7 }, (_, i) =>
      capitalize(weekdayFmt.format(new Date(2024, 0, 1 + i)))
    )
  }, [weekdayFmt])

  const dayMap = useMemo(() => aggregate(source.days, buildId), [source.days, buildId])
  const series = useMemo(() => buildSeries(dayMap, period), [dayMap, period])
  const streakInfo = useMemo(() => streaks(dayMap), [dayMap])

  const summary = useMemo(() => {
    const periodMinutes = series.reduce((sum, p) => sum + p.minutes, 0)
    const periodSessions = series.reduce((sum, p) => sum + p.sessions, 0)
    const activeDays = series.filter(isActive).length
    const totalMinutes =
      buildId === 'all'
        ? Math.max(0, source.totalMinutes || [...dayMap.values()].reduce((s, a) => s + a.minutes, 0))
        : [...dayMap.values()].reduce((s, a) => s + a.minutes, 0)
    const spanDays = period > 0 ? period : Math.max(1, series.length)
    const avgMinutes = activeDays > 0 ? periodMinutes / activeDays : 0
    const builds = source.builds.filter((b) => b.minutes > 0)
    const topBuild = [...builds].sort((a, b) => b.minutes - a.minutes)[0] ?? null
    const currentStreak = buildId === 'all' && Number.isFinite(source.streak)
      ? source.streak
      : streakInfo.current
    const bestStreak = buildId === 'all' && Number.isFinite(source.bestStreak)
      ? Math.max(source.bestStreak, streakInfo.best)
      : streakInfo.best
    return {
      periodMinutes,
      periodSessions,
      activeDays,
      totalMinutes,
      spanDays,
      avgMinutes,
      buildsCount: builds.length,
      topBuild,
      currentStreak,
      bestStreak
    }
  }, [series, buildId, dayMap, source, streakInfo])

  const chart = useMemo(() => {
    const values = series.map((p) => (metric === 'minutes' ? p.minutes : p.sessions))
    const rawMax = Math.max(1, ...values)
    const stepUnit = metric === 'minutes' ? (rawMax > 600 ? 120 : rawMax > 180 ? 60 : 30) : Math.max(1, Math.ceil(rawMax / 8))
    const max = Math.ceil(rawMax / stepUnit) * stepUnit
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f))
    const tickLabel = (v: number): string =>
      metric === 'minutes' ? formatCompact(v) : String(v)
    return { values, max, ticks, tickLabel }
  }, [series, metric])

  const calendar = useMemo(() => {
    const today = todayNoon()
    const start = new Date(today)
    start.setDate(start.getDate() - 364)
    const gridStart = new Date(start)
    gridStart.setDate(gridStart.getDate() - ((gridStart.getDay() + 6) % 7))

    const weeks: (CalCell | null)[][] = []
    const monthLabels: { col: number; label: string }[] = []
    const seenMonths = new Set<string>()
    const cursor = new Date(gridStart)
    let col = 0
    while (cursor <= today) {
      const week: (CalCell | null)[] = []
      for (let row = 0; row < 7; row++) {
        const inRange = cursor >= start && cursor <= today
        const key = dayKey(cursor)
        const agg = dayMap.get(key) ?? { minutes: 0, sessions: 0 }
        week.push(inRange ? { day: key, date: new Date(cursor), ...agg } : null)
        if (inRange) {
          const monthId = `${cursor.getFullYear()}-${cursor.getMonth()}`
          if (cursor.getDate() === 1 || (col === 0 && row === 0)) {
            if (!seenMonths.has(monthId)) {
              seenMonths.add(monthId)
              monthLabels.push({ col, label: monthFmt.format(cursor) })
            }
          }
        }
        cursor.setDate(cursor.getDate() + 1)
      }
      weeks.push(week)
      col += 1
    }
    const maxMinutes = Math.max(1, ...weeks.flat().map((c) => c?.minutes ?? 0))
    const active365 = weeks.flat().filter((c): c is CalCell => c !== null && isActive(c)).length
    return { weeks, monthLabels, maxMinutes, active365 }
  }, [dayMap, monthFmt])

  const weekdayHours = useMemo(() => {
    const matrix: number[][] = Array.from({ length: 7 }, (_, d) =>
      Array.from({ length: 24 }, (_, h) => Math.max(0, Number(source.weekdayHours[d]?.[h]) || 0))
    )
    const weekdayTotals = matrix.map((row) => row.reduce((s, v) => s + v, 0))
    const hourTotals = Array.from({ length: 24 }, (_, h) =>
      matrix.reduce((s, row) => s + (row[h] ?? 0), 0)
    )
    let peakDay = 0
    let peakHour = 0
    let peakValue = 0
    matrix.forEach((row, d) => {
      row.forEach((value, h) => {
        if (value > peakValue) {
          peakValue = value
          peakDay = d
          peakHour = h
        }
      })
    })
    return {
      matrix,
      weekdayTotals,
      hourTotals,
      maxCell: Math.max(1, peakValue),
      peakDay,
      peakHour,
      peakValue
    }
  }, [source.weekdayHours])

  const hoverInfo = useMemo<HoverInfo | null>(() => {
    if (hover === null || !series[hover]) return null
    const point = series[hover]
    const value = metric === 'minutes' ? point.minutes : point.sessions
    const step = PLOT_W / Math.max(1, series.length)
    const barH = (value / chart.max) * PLOT_H
    return {
      left: ((PAD.left + (hover + 0.5) * step) / CHART_W) * 100,
      top: ((PAD.top + PLOT_H - barH) / CHART_H) * 100,
      date: fullDateFmt.format(point.date),
      value: metric === 'minutes' ? formatDuration(value) : pluralize(value, sessionWords())
    }
  }, [hover, series, metric, chart.max, fullDateFmt])

  const monthBuckets = useMemo(() => {
    const year = new Date().getFullYear()
    const months = Array.from({ length: 12 }, () => 0)
    for (const [key, agg] of dayMap) {
      const date = fromDayKey(key)
      if (date && date.getFullYear() === year) months[date.getMonth()] += agg.minutes
    }
    const labels = Array.from({ length: 12 }, (_, m) => monthFmt.format(new Date(year, m, 1)))
    return { year, months, labels }
  }, [dayMap, monthFmt])

  const downloadCard = (): void => {
    const url = drawYearCard({
      year: monthBuckets.year,
      totalMinutes: summary.totalMinutes,
      activeDays: calendar.active365,
      sessions: Math.round(
        [...calendar.weeks.flat()]
          .filter((c): c is CalCell => c !== null)
          .reduce((s, c) => s + c.sessions, 0)
      ),
      bestStreak: summary.bestStreak,
      topBuild: summary.topBuild?.name ?? null,
      months: monthBuckets.months,
      monthLabels: monthBuckets.labels,
      weekdayHours: weekdayHours.matrix
    })
    if (!url) return
    const link = document.createElement('a')
    link.href = url
    link.download = `aeterna-stats-${monthBuckets.year}.png`
    link.click()
    toast({ tone: 'success', title: T('Карточка сохранена') })
  }

  const onChartMove = (event: MouseEvent<SVGSVGElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * CHART_W
    const step = PLOT_W / Math.max(1, series.length)
    const index = Math.floor((x - PAD.left) / step)
    setHover(index >= 0 && index < series.length ? index : null)
  }

  const step = PLOT_W / Math.max(1, series.length)
  const barW = Math.max(1.5, Math.min(24, step * 0.62))
  const labelStride = Math.max(1, Math.ceil(series.length / 8))
  const linePath = chart.values
    .map((v, i) => {
      const x = PAD.left + (i + 0.5) * step
      const y = PAD.top + PLOT_H - (v / chart.max) * PLOT_H
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(' ')
  const areaPath = series.length
    ? `${linePath} L ${(PAD.left + (series.length - 0.5) * step).toFixed(2)} ${PAD.top + PLOT_H} L ${(PAD.left + 0.5 * step).toFixed(2)} ${PAD.top + PLOT_H} Z`
    : ''

  const hasData = !loading && (source.totalMinutes > 0 || source.days.length > 0)

  return (
    <div className="h-full overflow-y-auto">
      <div className="st-page">
        <PageHeader
          title={T('Статистика')}
          subtitle={T('время в игре, ритм сессий и итоги года')}
          actions={
            <Button
              variant="soft"
              size="sm"
              icon={<ImageDown className="size-4" />}
              disabled={!hasData}
              onClick={downloadCard}
            >
              {T('Итоги года картинкой')}
            </Button>
          }
        />

        {loading ? (
          <div className="st-loading">
            <Activity className="size-4 animate-pulse" />
            {T('Загружаем статистику…')}
          </div>
        ) : !hasData ? (
          <EmptyState
            icon={<BarChart3 className="size-6" />}
            title={T('Статистика пока пуста')}
            description={T('Запусти игру хоть раз — здесь появятся часы, сессии, календарь и итоги года.')}
          />
        ) : (
          <>
            <div className="st-toolbar">
              <div className="st-periods" role="group" aria-label={T('Период')}>
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="st-chip"
                    data-active={period === p}
                    onClick={() => setPeriod(p)}
                  >
                    {periodLabel(p)}
                  </button>
                ))}
              </div>

              <div className="st-select-wrap">
                <select
                  className="st-select"
                  value={buildId}
                  aria-label={T('Сборка')}
                  onChange={(e) => setBuildId(e.target.value)}
                >
                  <option value="all">{T('Все сборки')}</option>
                  {source.builds.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="st-select-icon size-4" />
              </div>

              <div className="st-spacer" />

              <div className="st-seg" role="group" aria-label={T('Показатель')}>
                <button
                  type="button"
                  className="st-chip"
                  data-active={metric === 'minutes'}
                  onClick={() => setMetric('minutes')}
                >
                  {T('Время')}
                </button>
                <button
                  type="button"
                  className="st-chip"
                  data-active={metric === 'sessions'}
                  onClick={() => setMetric('sessions')}
                >
                  {T('Сессии')}
                </button>
              </div>

              <div className="st-seg" role="group" aria-label={T('Вид графика')}>
                <button
                  type="button"
                  className="st-chip"
                  data-active={mode === 'bars'}
                  onClick={() => setMode('bars')}
                >
                  {T('Столбцы')}
                </button>
                <button
                  type="button"
                  className="st-chip"
                  data-active={mode === 'lines'}
                  onClick={() => setMode('lines')}
                >
                  {T('Линии')}
                </button>
              </div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="st-cards"
            >
              <StatCard
                icon={<Timer className="size-4" />}
                label={T('Всего в игре')}
                value={formatDuration(summary.totalMinutes)}
                hint={summary.topBuild ? T('Любимая сборка: {name}', { name: summary.topBuild.name }) : undefined}
              />
              <StatCard
                icon={<Clock3 className="size-4" />}
                label={period === 0 ? T('За всё время') : T('За {n} дней', { n: period })}
                value={formatDuration(summary.periodMinutes)}
                hint={T('из {n} дней', { n: summary.spanDays })}
              />
              <StatCard
                icon={<Activity className="size-4" />}
                label={T('Сессий')}
                value={String(summary.periodSessions)}
                hint={pluralize(summary.activeDays, dayWords())}
              />
              <StatCard
                icon={<CalendarDays className="size-4" />}
                label={T('Активных дней')}
                value={String(summary.activeDays)}
                hint={T('из {n} дней', { n: summary.spanDays })}
              />
              <StatCard
                icon={<Flame className="size-4" />}
                label={T('Дней подряд')}
                value={String(summary.currentStreak)}
                hint={T('Рекорд: {v}', { v: pluralize(summary.bestStreak, dayWords()) })}
              />
              <StatCard
                icon={<TrendingIcon />}
                label={T('В среднем за день')}
                value={formatDuration(summary.avgMinutes)}
                hint={T('по дням, когда играли')}
              />
              <StatCard
                icon={<Layers className="size-4" />}
                label={T('Сборок')}
                value={String(summary.buildsCount)}
                hint={summary.topBuild ? summary.topBuild.name : T('пока нет')}
              />
            </motion.div>

            <div className="st-stack">
              <section className="panel st-section">
                <div className="st-section-head">
                  <div className="st-section-title">
                    <BarChart3 className="size-4" />
                    {T('Активность по дням')}
                  </div>
                  <div className="st-section-sub">
                    {periodLabel(period)} · {metric === 'minutes' ? T('Время') : T('Сессии')}
                  </div>
                </div>

                <div className="st-chart">
                  <svg
                    viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                    preserveAspectRatio="none"
                    onMouseMove={onChartMove}
                    onMouseLeave={() => setHover(null)}
                    role="img"
                    aria-label={T('Активность по дням')}
                  >
                    <defs>
                      <linearGradient id="st-area" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
                        <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {chart.ticks.map((tick, i) => {
                      const y = PAD.top + PLOT_H - (i / 4) * PLOT_H
                      return (
                        <g key={i}>
                          <line
                            className="st-chart-grid"
                            x1={PAD.left}
                            x2={CHART_W - PAD.right}
                            y1={y}
                            y2={y}
                          />
                          <text
                            className="st-chart-axis"
                            x={PAD.left - 8}
                            y={y + 4}
                            textAnchor="end"
                          >
                            {chart.tickLabel(tick)}
                          </text>
                        </g>
                      )
                    })}

                    {mode === 'bars'
                      ? series.map((point, i) => {
                        const value = chart.values[i]
                        const h = (value / chart.max) * PLOT_H
                        const x = PAD.left + i * step + (step - barW) / 2
                        return (
                          <rect
                            key={point.day}
                            className="st-chart-bar"
                            data-active={hover === i}
                            x={x}
                            y={PAD.top + PLOT_H - h}
                            width={barW}
                            height={Math.max(value > 0 ? 2 : 0, h)}
                            rx={Math.min(3, barW / 2)}
                          />
                        )
                      })
                      : (
                        <>
                          <path d={areaPath} fill="url(#st-area)" />
                          <path className="st-chart-line" d={linePath} />
                          {hover !== null && chart.values[hover] > 0 && (
                            <circle
                              className="st-chart-dot"
                              cx={PAD.left + (hover + 0.5) * step}
                              cy={PAD.top + PLOT_H - (chart.values[hover] / chart.max) * PLOT_H}
                              r={4.5}
                            />
                          )}
                        </>
                      )}

                    {series.map((point, i) =>
                      i % labelStride === 0 || i === series.length - 1
                        ? (
                          <text
                            key={`l-${point.day}`}
                            className="st-chart-axis"
                            x={PAD.left + (i + 0.5) * step}
                            y={CHART_H - 8}
                            textAnchor={
                              i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'
                            }
                          >
                            {dateFmt.format(point.date)}
                          </text>
                        )
                        : null
                    )}
                  </svg>

                  {hoverInfo && (
                    <div
                      className="st-tooltip"
                      style={{ left: `${hoverInfo.left}%`, top: `${Math.max(12, hoverInfo.top)}%` }}
                    >
                      <span className="st-tooltip-dim">{hoverInfo.date}</span>
                      {' · '}
                      <span>{hoverInfo.value}</span>
                    </div>
                  )}
                </div>
              </section>

              <div className="st-lower">
                <section className="panel st-section">
                  <div className="st-section-head">
                    <div className="st-section-title">
                      <CalendarDays className="size-4" />
                      {T('Календарь активности · 365 дней')}
                    </div>
                    <div className="st-section-sub">
                      {pluralize(calendar.active365, dayWords())}
                    </div>
                  </div>

                  <div className="st-cal">
                    <div
                      className="st-cal-months"
                      style={{
                        gridTemplateColumns: `repeat(${calendar.weeks.length}, 13px)`
                      }}
                    >
                      {calendar.monthLabels.map((m) => (
                        <span
                          key={`${m.col}-${m.label}`}
                          className="st-cal-month"
                          style={{ gridColumn: m.col + 1 }}
                        >
                          {m.label}
                        </span>
                      ))}
                    </div>

                    <div className="st-cal-body">
                      <div className="st-cal-weekdays">
                        {weekdayNames.map((name, i) => (
                          <span key={i}>{i % 2 === 0 ? name : ''}</span>
                        ))}
                      </div>

                      <div className="st-cal-weeks">
                        {calendar.weeks.map((week, wi) => (
                          <div key={wi} className="st-cal-week">
                            {week.map((cell, ri) =>
                              cell ? (
                                <div
                                  key={cell.day}
                                  className={`st-heat-cell st-heat-${heatLevel(cell.minutes, calendar.maxMinutes)}`}
                                  title={T('{date}: {duration}', {
                                    date: fullDateFmt.format(cell.date),
                                    duration: formatDuration(cell.minutes)
                                  })}
                                  onMouseEnter={() => setCalHover(cell.day)}
                                  onMouseLeave={() => setCalHover(null)}
                                />
                              ) : (
                                <div key={`e-${wi}-${ri}`} className="st-empty-cell" />
                              )
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="st-section-head" style={{ marginBottom: 0 }}>
                      <div className="st-section-sub" style={{ minHeight: 16 }}>
                        {calHover
                          ? (() => {
                            const cell = calendar.weeks.flat().find((c) => c?.day === calHover)
                            return cell
                              ? T('{date}: {duration}', {
                                date: fullDateFmt.format(cell.date),
                                duration: formatDuration(cell.minutes)
                              })
                              : ''
                          })()
                          : ''}
                      </div>
                      <div className="st-legend">
                        <span>{T('Меньше')}</span>
                        {[0, 1, 2, 3, 4].map((level) => (
                          <span key={level} className={`st-heat-cell st-heat-${level}`} />
                        ))}
                        <span>{T('Больше')}</span>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="panel st-section">
                  <div className="st-section-head">
                    <div className="st-section-title">
                      <Activity className="size-4" />
                      {T('Когда ты играешь')}
                    </div>
                    <div className="st-section-sub">
                      {weekdayHours.peakValue > 0
                        ? T('Пик: {day}, {hour}:00', {
                          day: weekdayNames[weekdayHours.peakDay],
                          hour: weekdayHours.peakHour
                        })
                        : T('дни недели и часы')}
                    </div>
                  </div>

                  <div className="st-week-scroll">
                    <div className="st-week-grid">
                      <span className="st-week-axis">{T('Всего')}</span>
                      {Array.from({ length: 24 }, (_, h) => (
                        <span key={`h-${h}`} className="st-week-axis">
                          {h % 3 === 0 ? h : ''}
                        </span>
                      ))}
                      <span className="st-week-axis">{T('Всего')}</span>

                      {weekdayNames.map((dayName, d) => (
                        <div key={`row-${d}`} style={{ display: 'contents' }}>
                          <span className="st-week-day">{dayName}</span>
                          {Array.from({ length: 24 }, (_, h) => {
                            const value = weekdayHours.matrix[d][h]
                            const tip = T('{day}, {hour}:00–{hour2}:00 · {duration}', {
                              day: dayName,
                              hour: h,
                              hour2: (h + 1) % 24,
                              duration: formatDuration(value)
                            })
                            return (
                              <div
                                key={`c-${d}-${h}`}
                                className={`st-hour-cell st-heat-${heatLevel(value, weekdayHours.maxCell)}`}
                                title={tip}
                                onMouseEnter={() => setHourHover(tip)}
                                onMouseLeave={() => setHourHover(null)}
                              />
                            )
                          })}
                          <span className="st-hour-total">
                            {formatCompact(weekdayHours.weekdayTotals[d])}
                          </span>
                        </div>
                      ))}

                      <span className="st-week-day">{T('Всего')}</span>
                      {weekdayHours.hourTotals.map((total, h) => (
                        <span key={`ht-${h}`} className="st-week-axis" title={formatDuration(total)}>
                          {total > 0 && h % 3 === 0 ? Math.round(total / 60) : ''}
                        </span>
                      ))}
                      <span className="st-hour-total">
                        {formatCompact(weekdayHours.weekdayTotals.reduce((s, v) => s + v, 0))}
                      </span>
                    </div>
                  </div>

                  <div className="st-section-sub" style={{ marginTop: 10, minHeight: 16 }}>
                    {hourHover ?? T('дни недели и часы')}
                  </div>
                </section>
              </div>

              <section className="panel st-section st-year">
                <div className="st-year-copy">
                  <div className="st-year-title">
                    <Trophy className="size-4" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 8 }} />
                    {T('Итоги года картинкой')}
                  </div>
                  <div className="st-year-desc">
                    {T('Собери карточку с главными цифрами года и сохрани её в PNG')}
                  </div>
                </div>
                <Button variant="primary" size="sm" icon={<Download className="size-4" />} onClick={downloadCard}>
                  {T('Скачать PNG')}
                </Button>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
  hint
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint?: string
}): JSX.Element {
  return (
    <div className="card st-card">
      <div className="st-card-top">
        <span className="truncate">{label}</span>
        <span className="st-card-icon">{icon}</span>
      </div>
      <div className="st-card-value">{value}</div>
      <div className="st-card-hint">{hint ?? ''}</div>
    </div>
  )
}

function TrendingIcon(): JSX.Element {
  return <Sparkles className="size-4" />
}
