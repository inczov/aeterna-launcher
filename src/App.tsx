import { useTheme } from './useTheme'
import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { motion } from 'framer-motion'
import { Background } from '@/components/common/Background'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { CrashNotice } from '@/components/common/CrashNotice'
import { Toasts } from '@/components/common/Toasts'
import { Splash } from '@/components/features/Splash'
import { Onboarding } from '@/components/features/Onboarding'
import { TitleBar } from '@/components/layout/TitleBar'
import { Sidebar } from '@/components/layout/Sidebar'
import { StatusBar } from '@/components/layout/StatusBar'
import { InstallStrip } from '@/components/layout/InstallStrip'
import { FileDropOverlay } from '@/components/features/FileDropOverlay'
import { UpdateBanner } from '@/components/features/UpdateBanner'
import { Home } from '@/pages/Home'

const Stats = lazy(() => import('@/pages/Stats').then(m => ({ default: m.Stats })))
const Builds = lazy(() => import('@/pages/Builds').then((m) => ({ default: m.Builds })))
const BuildPage = lazy(() => import('@/pages/BuildPage').then((m) => ({ default: m.BuildPage })))
const Mods = lazy(() => import('@/pages/Mods').then((m) => ({ default: m.Mods })))
const Accounts = lazy(() => import('@/pages/Accounts').then((m) => ({ default: m.Accounts })))
const Knowledge = lazy(() => import('@/pages/Knowledge').then((m) => ({ default: m.Knowledge })))
const Updates = lazy(() => import('@/pages/Updates').then((m) => ({ default: m.Updates })))
const Settings = lazy(() => import('@/pages/Settings').then((m) => ({ default: m.Settings })))
const Play = lazy(() => import('@/pages/Play').then((m) => ({ default: m.Play })))
const AiAssistant = lazy(() => import('@/pages/AiAssistant').then((m) => ({ default: m.AiAssistant })))
import { useSettings, FALLBACK_GAME_DIR_PATH } from '@/store/settings'
import { useStats } from '@/store/stats'
import { useUi } from '@/store/ui'
import { useAccounts } from '@/store/accounts'
import { useUpdates } from '@/store/updates'
import { useInstaller } from '@/store/installer'
import { useInstances } from '@/store/instances'
import { gameApi, appApi, configApi, updaterApi } from '@/lib/api'

let crashReportOnce: ReturnType<typeof appApi.consumeCrashReport> | null = null
import { useDiscordPresence } from '@/lib/useDiscordPresence'
import { sfx } from '@/lib/sound'
import { installGlobalMotion } from '@/lib/globalMotion'
import { scrubCrashLog } from '@/lib/ai'
import type { PageId } from '@/types'

import { T } from '@/lib/t'
const PAGES: Record<PageId, ComponentType> = {
  home: Home,
  builds: Builds,
  stats: Stats,
  build: BuildPage,
  mods: Mods,
  accounts: Accounts,
  knowledge: Knowledge,
  updates: Updates,
  ai: AiAssistant,
  settings: Settings,
  play: Play
}

const PAGE_NAMES: Record<PageId, string> = {
  home: T('Главная'),
  builds: T('Сборки'),
  stats: T('Статистика'),
  build: T('Страница сборки'),
  mods: T('Установка модов'),
  accounts: T('Аккаунты'),
  knowledge: T('База знаний'),
  updates: T('Обновления'),
  ai: T('ИИ-помощник'),
  settings: T('Настройки'),
  play: T('Запуск игры')
}

function idle(fn: () => void): void {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => fn(), { timeout: 1200 })
  } else {
    window.setTimeout(fn, 200)
  }
}

export function App(): JSX.Element {
  const page = useUi((s) => s.page)
  const go = useUi((s) => s.go)
  const animations = useSettings((s) => s.animations)
  const sounds = useSettings((s) => s.sounds)
  const volume = useSettings((s) => s.volume)
  const splashOn = useSettings((s) => s.splash)
  const gameDir = useSettings((s) => s.gameDir)
  const language = useSettings((s) => s.language)
  useTheme()
  const autoUpdate = useSettings((s) => s.autoUpdate)
  const Page = PAGES[page]

  useEffect(() => {
    sfx.configure({ enabled: sounds, volume })
  }, [sounds, volume])

  useEffect(() => {
    void appApi.setLanguage(language)
  }, [language])

  useEffect(() => {
    void configApi.set({ autoUpdate }).catch(() => undefined)
  }, [autoUpdate])



  useEffect(() => installGlobalMotion(), [])

  useEffect(() => {
    void appApi.info().then(info => {
      if (info.previewStats) go('stats')
    }).catch(() => {})
  }, [go])

  useEffect(() => {
    let active = true
    if (!crashReportOnce) crashReportOnce = appApi.consumeCrashReport()
    void crashReportOnce.then((report) => {
      if (active && report) useUi.getState().setCrashReport(report)
    })

    const onGlobalError = (event: ErrorEvent): void => {
      const report = {
        source: 'renderer' as const,
        message: scrubCrashLog(event.message || T('Необработанная ошибка интерфейса')),
        stack: scrubCrashLog(event.error instanceof Error ? event.error.stack ?? '' : ''),
        details: scrubCrashLog(`${event.filename || ''}:${event.lineno || 0}:${event.colno || 0}`)
      }
      useUi.getState().setCrashReport({
        ...report,
        id: `renderer-${Date.now()}`,
        occurredAt: new Date().toISOString()
      })
      void appApi.reportCrash(report)
    }

    window.addEventListener('error', onGlobalError)
    return () => {
      active = false
      window.removeEventListener('error', onGlobalError)
    }
  }, [])

  useEffect(() => {
    if (!splashOn) useUi.getState().finishBoot()
  }, [splashOn])

  useEffect(() => {
    let notified = ''
    const off = useUpdates.getState().listen()
    const offEvents = updaterApi.subscribe((event) => {
      if (event.type === 'available') {
        const version = event.info.version
        if (notified === version) return
        notified = version
        useUi.getState().toast({
          tone: 'info',
          title: T('Доступна новая версия {v}', { v: version }),
          description: T('Обновление появилось в баннере сверху.')
        })
      } else if (event.type === 'downloaded') {
        useUi.getState().toast({
          tone: 'success',
          title: T('Обновление скачано'),
          description: T('Установка начнётся автоматически.')
        })
      }
    })
    idle(() => void useUpdates.getState().refresh())
    return () => {
      offEvents()
      off()
    }
  }, [])

  useEffect(() => {
    if (gameDir !== FALLBACK_GAME_DIR_PATH) return
    void gameApi.defaultDir().then((dir) => {
      if (dir) useSettings.getState().set('gameDir', dir)
    })
  }, [gameDir])

  useEffect(() => {
    void useInstances.getState().refresh()
  }, [gameDir])

  useEffect(() => {
    void useAccounts.getState().refresh()
  }, [])

  useEffect(() => {
    idle(() => void useStats.getState().ensure())
  }, [])

  useDiscordPresence()

  useEffect(() => useInstaller.getState().listen(), [])

  useEffect(() => gameApi.onExit(({ code }) => {
    useUi.getState().setLaunch({ phase: code === 0 || code === null ? 'stopped' : 'error', progress: 0, task: '' })
  }), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {

      if (!useSettings.getState().onboarded) return
      const mod = e.ctrlKey || e.metaKey
      if (!mod) return
      const map: Record<string, PageId> = {
        '1': 'home',
        '2': 'builds',
        '3': 'mods',
        '4': 'accounts',
        '5': 'knowledge',
        '6': 'updates',
        '7': 'ai',
        '8': 'stats',
        ',': 'settings'
      }
      const target = map[e.key]
      if (target) {
        e.preventDefault()
        go(target)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  return (
    <ErrorBoundary area={T('Лаунчер')}>
      <div className={animations ? 'flex h-full flex-col' : 'anim-none flex h-full flex-col'}>
        <Background />

        <ErrorBoundary area={T('Панель окна')}>
          <TitleBar />
        </ErrorBoundary>

        <CrashNotice />

        <UpdateBanner />

        <div className="flex min-h-0 grow">
          <ErrorBoundary area={T('Меню')}>
            <Sidebar />
          </ErrorBoundary>

          <div className="flex min-h-0 min-w-0 grow flex-col">
            <main className="relative min-w-0 grow overflow-hidden">

              <motion.div
                key={page}
                initial={animations ? { opacity: 0, y: 10, filter: 'blur(5px)' } : false}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0"
              >
                <ErrorBoundary key={page} area={PAGE_NAMES[page]}>
                  <Suspense fallback={null}>
                    <Page />
                  </Suspense>
                </ErrorBoundary>
              </motion.div>
            </main>

            <ErrorBoundary area={T('Статус-бар')}>
              <InstallStrip />
              <StatusBar />
            </ErrorBoundary>
          </div>
        </div>

        <Toasts />
        <Onboarding />
        <FileDropOverlay />
        {splashOn && <Splash />}
      </div>
    </ErrorBoundary>
  )
}
