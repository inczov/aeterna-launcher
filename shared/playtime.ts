export interface Session {
  id: string
  name: string
  start: number
  end: number
}

export type PlaytimeRecord = { day: string; minutes: number; buildId: string; sessions: number }

export function summarize(sessions: Session[]) {
  const days = new Map<string, PlaytimeRecord>()
  const builds = new Map<string, { id: string; name: string; minutes: number; hours: number[][] }>()
  const matrix = () => Array.from({length: 7}, () => Array<number>(24).fill(0))
  const weekdayHours = matrix()
  let totalMinutes = 0
  for (const {id, name, start, end} of sessions) {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
    const build = builds.get(id) ?? {id, name, minutes: 0, hours: matrix()}
    build.name = name
    builds.set(id, build)
    for (let t = start; t < end;) {
      const d = new Date(t)
      const hour = d.getHours()
      const weekday = (d.getDay() + 6) % 7
      const day = [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
      const next = Math.min(end, t + 3600000 - d.getMinutes()*60000 - d.getSeconds()*1000 - d.getMilliseconds())
      const minutes = (next - t) / 60000
      const key = day + ':' + id
      const row = days.get(key) ?? {day, minutes:0, sessions:0, buildId:id}
      if (t === start) row.sessions++
      row.minutes += minutes
      days.set(key,row)
      weekdayHours[weekday][hour] += minutes
      build.hours[weekday][hour] += minutes
      build.minutes += minutes
      totalMinutes += minutes
      t = next
    }
  }
  return {totalMinutes, days: [...days.values()], weekdayHours, builds: [...builds.values()]}
}
export type PlaytimeData = ReturnType<typeof summarize>
