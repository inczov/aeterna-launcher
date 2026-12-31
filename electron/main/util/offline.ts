import { createHash } from 'node:crypto'

export function offlineUuid(name: string): string {
  const hash = createHash('md5').update(`OfflinePlayer:${name}`, 'utf8').digest('hex')
  const variant = (((parseInt(hash.slice(16, 17), 16) & 0x3) | 0x8) >>> 0).toString(16)

  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `3${hash.slice(13, 16)}`,
    variant + hash.slice(17, 20),
    hash.slice(20, 32)
  ].join('-')
}


export const isValidNick = (name: string): boolean => /^[A-Za-z0-9_]{3,16}$/.test(name.trim())