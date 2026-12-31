import { useSettings } from '@/store/settings'
import { translate, localeOf, type Lang } from '../../shared/translate'


export const currentLang = (): Lang => useSettings.getState().language


export function T(ru: string, vars?: Record<string, unknown>): string {
  return translate(currentLang(), ru, vars)
}


export const locale = (): string => localeOf(currentLang())
