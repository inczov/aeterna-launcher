export interface Session {
  id: string
  name: string
  start: number
  end: number
}

export type PlaytimeRecord = { day: string; minutes: number; buildId: string; sessions: number }

export function summarize(sessions: Session[]) {
  const days = new Map<string, PlaytimeRecord>()
  const builds = new Map<string, { id: string; name: string; minutes: number }>()
  let totalMinutes = 0
  for (const {id, name, start, end} of sessions) {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
    const build = builds.get(id) ?? {id, name, minutes: 0}
    build.name = name
    builds.set(id, build)
    for (let t = start; t < end;) {
      const d = new Date(t)
      const day = [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
      const next = Math.min(end, d.setHours(24, 0, 0, 0))
      const minutes = (next - t) / 60000
      const key = day + ':' + id
      const row = days.get(key) ?? {day, minutes:0, sessions:0, buildId:id}
      if (t === start) row.sessions++
      row.minutes += minutes
      days.set(key,row)
      build.minutes += minutes
      totalMinutes += minutes
      t = next
    }
  }
  return {totalMinutes, days: [...days.values()], builds: [...builds.values()]}
}
export type PlaytimeData = ReturnType<typeof summarize>
