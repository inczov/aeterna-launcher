

export function skinUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined
  return raw.replace(/^http:\/\//, 'https://')
}
