

import { EN } from './en'

export type Lang = 'ru' | 'en'

export function fill(text: string, vars?: Record<string, unknown>): string {
  if (!vars) return text
  let out = text
  for (const [name, value] of Object.entries(vars)) {
    out = out.split(`{${name}}`).join(String(value))
  }
  return out
}

export function translate(lang: Lang, ru: string, vars?: Record<string, unknown>): string {
  const text = lang === 'en' ? (EN[ru] ?? ru) : ru
  return fill(text, vars)
}


export const localeOf = (lang: Lang): string => (lang === 'en' ? 'en-US' : 'ru-RU')
