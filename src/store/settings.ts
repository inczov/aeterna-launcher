import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Language = 'ru' | 'en'
export type Theme = 'dark' | 'light' | 'minimal' | 'amoled' | 'blue' | 'aurora' | 'violet' | 'sunset'

export interface Settings {
  animations: boolean
  sounds: boolean
  volume: number
  splash: boolean

  snow: boolean

  language: Language
  theme: Theme
  accentColor: string
  customAccent: string
  panelOpacity: number
  panelBlur: number
  backgroundImage: string
  homeLayout: 'library' | 'play'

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
  snow: false,
  language: 'ru',
  theme: 'dark',
  accentColor: '#f094ac',
  customAccent: '#f472b6',
  panelOpacity: 0.76,
  panelBlur: 12,
  backgroundImage: '',
  homeLayout: 'library',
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

export const SETTINGS_VERSION = 9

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
  if (!['dark', 'light', 'minimal', 'amoled', 'blue', 'aurora', 'violet', 'sunset'].includes(data.theme ?? '')) data.theme = 'dark'
  if (version < 7 && data.language !== 'en' && data.language !== 'ru') {
    data.language = 'ru'
  }
  if (version < 8) {
    if (typeof data.accentColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(data.accentColor)) {
      data.accentColor = '#ffffff'
    }
    if (typeof data.customAccent !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(data.customAccent)) {
      data.customAccent = '#f472b6'
    }
    if (typeof data.panelOpacity !== 'number' || data.panelOpacity < 0.4 || data.panelOpacity > 1) {
      data.panelOpacity = 1
    }
    if (typeof data.panelBlur !== 'number' || data.panelBlur < 0 || data.panelBlur > 40) {
      data.panelBlur = 12
    }
    if (typeof data.backgroundImage !== 'string') data.backgroundImage = ''
    if (data.homeLayout !== 'library' && data.homeLayout !== 'play') data.homeLayout = 'library'
  }

  if (version < 9 && data.theme === 'dark' && data.accentColor === '#ffffff' && data.panelOpacity === 1) {
    data.accentColor = '#f094ac'
    data.panelOpacity = 0.76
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
      partialize: ({ backgroundImage, ...settings }) => ({ ...settings, backgroundImage: backgroundImage.length < 1500000 ? backgroundImage : '' }),
      migrate
    }
  )
)
