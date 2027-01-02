import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { Activity, BarChart3, ChevronDown, ChevronLeft, ChevronRight, LineChart } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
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

function ActivityCalendar({days, source, buildId}: {
  days: Map<string, DayAgg>
  source: PlaytimeData
  buildId: string
}): JSX.Element {
  const loc = locale()
  const today = todayNoon()
  const todayKey = dayKey(today)
  const [month, setMonth] = useState('')
  const [selected, setSelected] = useState('')
  const dateLabel = useMemo(() => new Intl.DateTimeFormat(loc, {
    weekday: 'long', day: 'numeric', month: 'long'
  }), [loc])
  const monthLabel = useMemo(() => new Intl.DateTimeFormat(loc, {
    month: 'long', year: 'numeric'
  }), [loc])
  const weekday = useMemo(() => new Intl.DateTimeFormat(loc, { weekday: 'short' }), [loc])
  const shortMonth = useMemo(() => new Intl.DateTimeFormat(loc, { month: 'short' }), [loc])

  const months = useMemo(() => {
    const now = todayNoon()
    const oldest = fromDayKey([...days.keys()].sort()[0] ?? '') ?? now
    const age = (now.getFullYear()-oldest.getFullYear())*12 + now.getMonth()-oldest.getMonth()
    return Array.from({length: Math.max(13, age + 1)}, (_, i) =>
      dayKey(new Date(now.getFullYear(), now.getMonth()-i, 1, 12)))
  }, [days, todayKey])

  const first = fromDayKey(month) ?? new Date(today)
  const mondayOffset = (first.getDay() + 6) % 7
  if (!month) first.setDate(first.getDate() - mondayOffset - 28)
  const count = month ? new Date(first.getFullYear(), first.getMonth()+1, 0).getDate() : 35
  const cells = Array.from({length: count}, (_, i) => {
    const date = new Date(first)
    date.setDate(first.getDate()+i)
    const key = dayKey(date)
    return {date, key, ...(days.get(key) ?? {minutes: 0, sessions: 0})}
  })
  const available = cells.filter(c => c.key <= todayKey)
  const active = available.filter(isActive)
  const current = available.find(c => c.key === selected) ?? active.at(-1) ?? available.at(-1)!
  const max = Math.max(1,...active.map(c=>c.minutes))
  const index = months.indexOf(month)
  const chooseMonth = (key: string) => {
    setMonth(key)
    setSelected('')
  }
  const builds = source.days
    .filter(row => row.day === current.key && (buildId === 'all' || row.buildId === buildId))
    .sort((a,b) => b.minutes - a.minutes)
  const duration = (minutes: number) => minutes < .5 && minutes > 0 ? T('Меньше минуты') : formatDuration(minutes)
  return (
    <section className="panel st-section activity-calendar" aria-label={T('Календарь активности')}>
      <div className="st-section-head">
        <h2 className="st-section-title">{T('Календарь активности')}</h2>
        <div className="calendar-nav">
          <button type="button" onClick={()=>{chooseMonth(''); setSelected(todayKey)}}>{T('Сегодня')}</button>
          <button type="button" aria-label={T('Предыдущий месяц')} disabled={index === months.length-1}
            onClick={()=>chooseMonth(months[index < 0 ? 1 : index+1])}><ChevronLeft size={17}/></button>
          <label>
            <select aria-label={T('Выбрать месяц')} value={month} onChange={e=>chooseMonth(e.target.value)}>
              <option value="">{T('Последние 5 недель')}</option>
              {months.map(key=><option key={key} value={key}>{monthLabel.format(fromDayKey(key)!)}</option>)}
            </select>
            <ChevronDown size={14}/>
          </label>
          <button type="button" aria-label={T('Следующий месяц')} disabled={index <= 0}
            onClick={()=>chooseMonth(months[index-1])}><ChevronRight size={17}/></button>
        </div>
      </div>
      <div className="calendar-grid" onKeyDown={event=>{
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'))
        const i = buttons.indexOf(event.target as HTMLButtonElement)
        const offset = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7}[event.key]
        if (i < 0 || !offset) return
        event.preventDefault()
        buttons[i+offset]?.focus()
        buttons[i+offset]?.click()
      }}>
        {Array.from({length:7},(_,i)=><span key={i}>{weekday.format(new Date(2024,0,i+1))}</span>)}
        {cells.map(({key,date,minutes,sessions},i)=>{
          const future = key > todayKey
          const label = dateLabel.format(date)
          const details = minutes ? duration(minutes) + ' · ' + pluralize(sessions,sessionWords()) : T('Нет активности')
          return <button type="button" key={key} disabled={future} aria-current={key===todayKey?'date':undefined}
            tabIndex={key===current.key ? 0 : -1} aria-pressed={key===current.key} aria-label={future?label:label+', '+details}
            title={future?label:label+' · '+details}
            style={{gridColumnStart:i===0 && month ? mondayOffset+1 : undefined}}
            onClick={()=>setSelected(key)}>
            <span>{date.getDate()}{!month && (!i || date.getDate()===1) && <em> {shortMonth.format(date)}</em>}</span>
            {minutes>0 && <><span className="calendar-duration">{duration(minutes)}</span>
              <i style={{width:Math.max(4,minutes/max*100)+'%'}}/></>}
          </button>
        })}
      </div>
      <div className="calendar-detail" aria-live="polite">
        <div><strong>{dateLabel.format(current.date)}</strong>
          <span>{isActive(current) ? duration(current.minutes)+' · '+pluralize(current.sessions,sessionWords()) : T('Нет активности')}</span>
        </div>
        {builds.map(row=><div key={row.buildId}>
          <span>{source.builds.find(b=>b.id===row.buildId)?.name ?? row.buildId}</span>
          {builds.length>1 && <span>{duration(row.minutes)}</span>}
        </div>)}
      </div>
    </section>
  )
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

  const source = data ?? fetched ?? EMPTY_DATA

  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }),
    [loc]
  )
  const fullDateFmt = useMemo(
    () => new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric' }),
    [loc]
  )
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
        <PageHeader title={T('Статистика')} />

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

              <ActivityCalendar days={dayMap} source={source} buildId={buildId}/>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
