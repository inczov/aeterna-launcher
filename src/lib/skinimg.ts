

const enc = (nick: string): string => encodeURIComponent(nick)


export function bodyUrls(nick: string): string[] {
  const n = enc(nick)
  return [
    `https://mc-heads.net/body/${n}/200`,
    `https://minotar.net/armor/body/${n}/200.png`,
    `https://mc-heads.net/avatar/${n}/128`
  ]
}


export function headUrls(nick: string): string[] {
  const n = enc(nick)
  return [`https://mc-heads.net/avatar/${n}/64`, `https://minotar.net/helm/${n}/64.png`]
}


export const NICK_RE = /^[A-Za-z0-9_]{3,16}$/
