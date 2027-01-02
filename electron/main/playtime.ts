import { app } from 'electron'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { summarize, type Session } from '../../shared/playtime'

let history: Session[] | undefined
let current: Session | undefined
const file = () => join(app.getPath('userData'), 'playtime.json')
function sessions(): Session[] {
  if (!history) {
    const saved = existsSync(file()) ? JSON.parse(readFileSync(file(), 'utf8')) : []
    if (!Array.isArray(saved)) throw Error('Некорректный файл статистики')
    history = saved
  }
  return history
}

function save(): void {
  if (!current) return
  current.end = Date.now()
  try {
    const tmp = file() + '.tmp'
    writeFileSync(tmp, JSON.stringify(sessions()))
    renameSync(tmp, file())
  } catch (error) {
    console.warn('Playtime:', error)
  }
}

export function startSession(id:string, name:string): () => void {
  const session = {id, name, start:Date.now(), end:Date.now()}
  try {
    sessions().push(session)
  } catch (error) {
    console.warn('Playtime:', error)
    return () => {}
  }
  current = session
  const timer = setInterval(save, 60000)
  app.once('before-quit', save)
  return () => {
    clearInterval(timer)
    app.off('before-quit',save)
    if (current !== session) return
    save()
    current = undefined
  }
}

// A private preview is never appended to the user's recorded sessions.
export async function playtime() {
  let preview
  try {
    const raw = await readFile(join(app.getPath('userData'), 'playtime-preview.json'), 'utf8')
    const rows: Session[] = JSON.parse(raw)
    if (Array.isArray(rows) && rows.length <= 3000 && rows.every(row =>
      typeof row.name === 'string' && typeof row.id === 'string' &&
      Number.isSafeInteger(row.start) && Number.isSafeInteger(row.end) &&
      row.end > row.start && row.end - row.start <= 86400000
    )) preview = summarize(rows)
  } catch {
    // Optional fixture, absent in a normal installation.
  }
  if (current) current.end = Date.now()
  return { ...summarize(sessions()), preview }
}
