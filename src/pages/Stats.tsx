import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { Activity, BarChart3, ChevronDown, Download, LineChart } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/Button'
import { gameApi } from '@/lib/api'
import { T, locale } from '@/lib/t'
import { pluralize } from '@/lib/format'
import { useUi } from '@/store/ui'
import '@/styles/stats.css'

import type { PlaytimeData, PlaytimeRecord } from '@shared/playtime'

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
  return T('{h}ч {m}м', { h, m })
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

  ctx.fillStyle = dim
  ctx.font = `400 12px ${font}`
  ctx.fillText(T('Aeterna · {year}', { year: params.year }), 990, 630)

  return canvas.toDataURL('image/png')
}

export function Stats({ data }: { data?: PlaytimeData }): JSX.Element {
  const toast = useUi((s) => s.toast)
  const loc = locale()

  const [fetched, setFetched] = useState<PlaytimeData | null>(data ?? null)
  const [preview, setPreview] = useState<PlaytimeData>()
  const [showPreview, setShowPreview] = useState(() => localStorage.getItem('stats.preview') !== 'off')
  const [loading, setLoading] = useState(!data)
  const [period, setPeriod] = useState<Period>(30)
  const [buildId, setBuildId] = useState('all')
  const [metric, setMetric] = useState<Metric>('minutes')
  const [mode, setMode] = useState<ChartMode>('bars')
  const [hover, setHover] = useState<number | null>(null)
  const [calHover, setCalHover] = useState<string | null>(null)

  useEffect(() => {
    if (data) {
      setFetched(data)
      setLoading(false)
      return
    }
    let alive = true
    setLoading(true)
    const refresh = () => void gameApi.playtime()
      .then(reply => {
        if (!alive) return
        setFetched(reply)
        setPreview(reply.preview)
      })
      .catch(() => { if (alive) toast({tone:'error',title:T('Не удалось загрузить статистику')}) })
      .finally(() => { if (alive) setLoading(false) })
    refresh()
    const off = gameApi.onExit(refresh)
    const timer = window.setInterval(refresh, 30000)
    return () => {
      alive = false
      off()
      clearInterval(timer)
    }
  }, [data, toast])

  const source = data ?? (showPreview && preview ? preview : fetched) ?? EMPTY_DATA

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

  const summary = useMemo(() => {
    const periodMinutes = series.reduce((sum, p) => sum + p.minutes, 0)
    const periodSessions = series.reduce((sum, p) => sum + p.sessions, 0)
    const activeDays = series.filter(isActive).length
    const totalMinutes =
      buildId === 'all'
        ? Math.max(0, source.totalMinutes || [...dayMap.values()].reduce((s, a) => s + a.minutes, 0))
        : [...dayMap.values()].reduce((s, a) => s + a.minutes, 0)
    const avgMinutes = activeDays > 0 ? periodMinutes / activeDays : 0
    return {periodMinutes, periodSessions, activeDays, totalMinutes, avgMinutes}
  }, [series, buildId, dayMap, source.totalMinutes])

  const chart = useMemo(() => {
    const values = series.map((p) => (metric === 'minutes' ? p.minutes : p.sessions))
    const rawMax = Math.max(1, ...values)
    const stepUnit = metric === 'sessions' ? 1 : rawMax > 180 ? 60 : rawMax > 60 ? 30 : 15
    const max = Math.ceil(rawMax / (4 * stepUnit)) * 4 * stepUnit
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
    const yearDays = new Map([...dayMap].filter(([key])=>key.startsWith(monthBuckets.year+'-')))
    const minutes = new Map<string, number>()
    for (const row of source.days) {
      if (yearDays.has(row.day) && (buildId === 'all' || row.buildId === buildId)) {
        minutes.set(row.buildId, (minutes.get(row.buildId) ?? 0) + row.minutes)
      }
    }
    const favorite = [...minutes].sort((a,b)=>b[1]-a[1])[0]?.[0]
    const url = drawYearCard({
      year: monthBuckets.year,
      totalMinutes: monthBuckets.months.reduce((sum,n)=>sum+n,0),
      activeDays: yearDays.size,
      sessions: [...yearDays.values()].reduce((s,c)=>s+c.sessions,0),
      bestStreak: streaks(yearDays).best,
      topBuild: source.builds.find(b=>b.id === favorite)?.name ?? null,
      months: monthBuckets.months,
      monthLabels: monthBuckets.labels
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

  const hasData = source.totalMinutes > 0 || source.days.length > 0

  return (
    <div className="h-full overflow-y-auto">
      <div className="st-page">
        <PageHeader
          title={preview && showPreview ? 'Статистика · демо' : T('Статистика')}
          actions={<>
            {preview && <Button size="sm" variant="soft" onClick={()=>{
              localStorage.setItem('stats.preview',showPreview ? 'off' : 'on')
              setBuildId('all')
              setShowPreview(!showPreview)
            }}>{showPreview ? 'Моя статистика' : 'Показать демо'}</Button>}
            <Button variant="ghost" size="sm" icon={<Download className="size-4" />}
              disabled={!hasData} onClick={downloadCard}>{T('Итоги года')}</Button>
          </>}
        />

        {loading ? (
          <div className="st-loading">
            <Activity className="size-4 animate-pulse" />
            {T('Загружаем статистику…')}
          </div>
        ) : (
          <>
          {!hasData && <p className="mb-4 text-sm text-[var(--text-dim)]">Здесь появится время в игре после первого запуска Minecraft с этой версией лаунчера.</p>}
            <div className="st-toolbar">
              <div className="st-periods" role="group" aria-label={T('Период')}>
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="st-chip"
                    aria-pressed={period === p}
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


            </div>

            <dl className="st-cards">
              <div><dt>{T('Всего в игре')}</dt><dd>{formatDuration(summary.totalMinutes)}</dd></div>
              <div><dt>{period ? T('За {n} дней', {n:period}) : T('В среднем за день')}</dt>
                <dd>{formatDuration(period ? summary.periodMinutes : summary.avgMinutes)}</dd></div>
              <div><dt>{T('Сессий')}</dt><dd>{summary.periodSessions}</dd></div>
              <div><dt>{T('Активных дней')}</dt><dd>{summary.activeDays}</dd></div>
            </dl>
            <div className="st-stack">
              <section className="panel st-section">
                <div className="st-section-head">
                  <div className="st-seg" role="group" aria-label={T('Показатель')}>
                    {(['minutes','sessions'] as const).map(key=>(
                      <button key={key} className="st-chip" aria-pressed={metric===key}
                        data-active={metric===key} onClick={()=>setMetric(key)}>
                        {key==='minutes' ? T('Время') : T('Сессии')}
                      </button>
                    ))}
                  </div>
                  <div className="st-view">
                    {(['bars','lines'] as const).map(key=>(
                      <button key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}
                        title={key==='bars' ? T('Столбцы') : T('Линии')}>
                        {key==='bars' ? <BarChart3 size={17}/> : <LineChart size={17}/>}
                      </button>
                    ))}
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
                      (i % labelStride === 0 && series.length - 1 - i >= labelStride) || i === series.length - 1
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
                        gridTemplateColumns: `repeat(${calendar.weeks.length}, minmax(8px,1fr))`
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
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
