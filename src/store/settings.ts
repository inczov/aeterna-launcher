import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Language = 'ru' | 'en'
export type Theme = 'dark' | 'light'

export interface Settings {
  animations: boolean
  sounds: boolean
  volume: number
  splash: boolean

  snow: boolean

  language: Language
  theme: Theme

  onboarded: boolean

  ram: number

  ramAuto: boolean
  javaPath: string
  gameDir: string
  gameWidth: number
  gameHeight: number
  fullscreen: boolean
  showConsole: boolean
  autoUpdate: boolean
  defaultVersion: string
  defaultLoader: string

  activeBuild: string

  activeInstance: string
}

const FALLBACK_GAME_DIR = 'C:\\Minecraft\\aeterna'
export const FALLBACK_GAME_DIR_PATH = FALLBACK_GAME_DIR

export const DEFAULT_SETTINGS: Settings = {
  animations: true,
  sounds: true,
  volume: 0.45,
  splash: true,
  snow: true,
  language: 'ru',
  theme: 'dark',
  onboarded: false,

  ram: 4096,
  ramAuto: true,
  javaPath: '',
  gameDir: FALLBACK_GAME_DIR,
  gameWidth: 1280,
  gameHeight: 720,
  fullscreen: false,
  showConsole: false,
  autoUpdate: true,
  defaultVersion: '',
  defaultLoader: 'Fabric',
  activeBuild: '',
  activeInstance: ''
}

interface SettingsStore extends Settings {
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void
  reset: () => void
}

export const SETTINGS_VERSION = 7

const migrate = (state: unknown, version: number): unknown => {
  const data = state as Partial<Settings> & { accent?: unknown }

  if (version < 2 && typeof data.ram === 'number' && data.ram < 512) {
    data.ram = data.ram * 1024
  }
  if (!data.gameWidth) data.gameWidth = DEFAULT_SETTINGS.gameWidth
  if (!data.gameHeight) data.gameHeight = DEFAULT_SETTINGS.gameHeight
  if (!data.gameDir || data.gameDir === FALLBACK_GAME_DIR_PATH || data.gameDir.trim() === '') {
    data.gameDir = FALLBACK_GAME_DIR_PATH
  }
  if (version < 4 && typeof data.ramAuto !== 'boolean') {
    data.ramAuto = true
  }
  if (version < 5 && 'accent' in data) {
    delete data.accent
  }
  if (version < 6) {
    data.onboarded = true
  }
  if (data.theme !== 'light' && data.theme !== 'dark') data.theme = 'dark'
  if (version < 7 && data.language !== 'en' && data.language !== 'ru') {
    data.language = 'ru'
  }

  return data
}


export const LANG_RELOAD_KEY = 'aeterna.langReload'

function reloadForLanguage(): void {
  try {
    window.sessionStorage.setItem(LANG_RELOAD_KEY, '1')
  } catch {
  }
  window.setTimeout(() => window.location.reload(), 160)
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      set: (key, value) => {
        const changed = key === 'language' && get().language !== value
        set({ [key]: value } as Partial<Settings>)


        if (changed) reloadForLanguage()
      },
      reset: () => set({ ...DEFAULT_SETTINGS })
    }),
    {
      name: 'aeterna.settings',
      version: SETTINGS_VERSION,
      migrate
    }
  )
)