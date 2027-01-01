import { locale } from '@/lib/t'
import { LANG_RELOAD_KEY } from '@/store/settings'
import { create } from 'zustand'
import type { BuildFileKind, LaunchState, LogLine, PageId, Toast } from '@/types'
import type { CrashReport } from '../../electron/preload/index'
import { sfx } from '@/lib/sound'

interface UiStore {
  page: PageId
  booted: boolean
  finishBoot: () => void

  toasts: Toast[]
  toast: (t: Omit<Toast, 'id'>) => void
  dismissToast: (id: string) => void

  launch: LaunchState
  setLaunch: (patch: Partial<LaunchState>) => void

  logs: LogLine[]
  addLog: (level: LogLine['level'], text: string) => void
  clearLogs: () => void

  launchRequest: number
  requestLaunch: () => void
  consumeLaunch: (request: number) => void

  buildId: string | null

  dropTarget: { instanceId: string; kind: BuildFileKind } | null
  setDropTarget: (target: { instanceId: string; kind: BuildFileKind } | null) => void

  crashReport: CrashReport | null
  setCrashReport: (report: CrashReport | null) => void
  dismissCrashReport: () => void

  aiRequest: { id: string; message: string } | null
  sendToAi: (message: string) => void
  consumeAiRequest: (id: string) => void

  openBuild: (id: string) => void

  go: (page: PageId) => void
}

const afterLanguageReload = ((): boolean => {
  try {
    const flag = window.sessionStorage.getItem(LANG_RELOAD_KEY) === '1'
    if (flag) window.sessionStorage.removeItem(LANG_RELOAD_KEY)
    return flag
  } catch {
    return false
  }
})()

const initialLaunch: LaunchState = { phase: 'idle', progress: 0, task: '' }

export const useUi = create<UiStore>()((set, get) => ({
  page: afterLanguageReload ? 'settings' : 'home',
  booted: afterLanguageReload,
  finishBoot: () => set({ booted: true }),

  toasts: [],
  toast: (t) => {
    const id = Math.random().toString(36).slice(2)
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }))
    if (t.tone === 'success') sfx.success()
    else if (t.tone === 'error') sfx.error()
    else sfx.notify()
    window.setTimeout(() => get().dismissToast(id), 4200)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  launch: initialLaunch,
  setLaunch: (patch) => set((s) => ({ launch: { ...s.launch, ...patch } })),

  logs: [],
  addLog: (level, text) =>
    set((s) => ({
      logs: [
        ...s.logs.slice(-400),
        {
          time: new Date().toLocaleTimeString(locale(), { hour12: false }),
          level,
          text
        }
      ]
    })),
  clearLogs: () => set({ logs: [] }),

  launchRequest: 0,
  requestLaunch: () => set((s) => ({ launchRequest: s.launchRequest + 1 })),
  consumeLaunch: (request) => set((s) => s.launchRequest === request ? { launchRequest: 0 } : {}),

  buildId: null,
  dropTarget: null,
  setDropTarget: (dropTarget) => set({ dropTarget }),
  crashReport: null,
  setCrashReport: (report) => set({ crashReport: report }),
  dismissCrashReport: () => set({ crashReport: null }),

  aiRequest: null,
  sendToAi: (message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    if (get().page !== 'ai') sfx.page()
    set({ page: 'ai', aiRequest: { id, message } })
  },
  consumeAiRequest: (id) =>
    set((s) => (s.aiRequest?.id === id ? { aiRequest: null } : {})),

  openBuild: (id) => {
    if (get().page !== 'build') sfx.page()
    set({ page: 'build', buildId: id })
  },

  go: (page) => {
    if (get().page === page) return
    sfx.page()
    set({ page })
  }
}))

export const isGameRunning = (phase: LaunchState['phase']): boolean =>
  phase === 'starting' || phase === 'running' || phase === 'stopping'
