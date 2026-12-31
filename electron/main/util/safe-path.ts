import { isAbsolute, relative, resolve } from 'node:path'

export function safeJoin(base: string, name: string): string | null {
  if (!name || name.includes('\0')) return null

  const root = resolve(base)
  const target = resolve(root, name)
  const rel = relative(root, target)

  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null

  return target
}

export function safeSegment(name: string, fallback = 'unknown'): string {
  const clean = (name ?? '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\.+$/, '')
    .trim()

  if (!clean || clean === '.' || clean === '..') return fallback
  return clean
}
