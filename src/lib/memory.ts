import { T } from '@/lib/t'


const MB_PER_MOD = 26

const BASE_MB = 2048

const MAX_MB = 8192

const MIN_MB = 1024

export function recommendedRam(mods: number, totalMem: number): number {
  const wanted = BASE_MB + Math.max(0, mods) * MB_PER_MOD

  const cap = totalMem > 0 ? Math.floor((totalMem * 0.55) / (1024 * 1024)) : MAX_MB
  const limit = Math.min(MAX_MB, cap > 0 ? cap : MAX_MB)

  const value = Math.max(MIN_MB, Math.min(wanted, limit))
  return Math.round(value / 512) * 512
}

export function effectiveRam(
  auto: boolean,
  manual: number,
  mods: number,
  totalMem: number
): number {
  if (!auto) return manual
  return recommendedRam(mods, totalMem)
}

export function formatGb(mb: number): string {
  const gb = mb / 1024
  const rounded = Math.round(gb * 10) / 10
  return T('{v} ГБ', { v: String(rounded).replace('.', ',') })
}


export function formatBytes(bytes: number): string {
  if (!bytes) return '-'
  return T('{v} ГБ', { v: (bytes / 1024 / 1024 / 1024).toFixed(1).replace('.', ',') })
}
