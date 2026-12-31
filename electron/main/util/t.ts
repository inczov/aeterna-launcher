import { translate, localeOf, type Lang } from '../../../shared/translate'

let lang: Lang = 'ru'


export function setMainLanguage(value: unknown): Lang {
  lang = value === 'en' ? 'en' : 'ru'
  return lang
}

export const mainLanguage = (): Lang => lang


export function T(ru: string, vars?: Record<string, unknown>): string {
  return translate(lang, ru, vars)
}

export const mainLocale = (): string => localeOf(lang)
