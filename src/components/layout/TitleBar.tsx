import {
  Maximize2,
  Minimize2,
  Minus,
  RefreshCw,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  X
} from 'lucide-react'
import clsx from 'clsx'
import { IconButton } from '@/components/ui/Button'
import { useSettings } from '@/store/settings'
import { useUpdates } from '@/store/updates'
import { useUi } from '@/store/ui'
import { useMaximized } from '@/lib/hooks'
import { sfx } from '@/lib/sound'
import { useT } from '@/lib/i18n'

export function TitleBar(): JSX.Element {
  const t = useT()
  const maximized = useMaximized()
  const sounds = useSettings((s) => s.sounds)
  const theme = useSettings((s) => s.theme)
  const setSetting = useSettings((s) => s.set)
  const toast = useUi((s) => s.toast)

  const api = window.aeterna?.window

  const toggleTheme = (): void => {
    const next = theme === 'light' ? 'dark' : 'light'
    const root = document.documentElement
    const motionEnabled = useSettings.getState().animations &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches



    if (motionEnabled && 'startViewTransition' in document) {
      const transitionDocument = document as Document & {
        startViewTransition?: (callback: () => void) => { finished?: Promise<void> }
      }
      transitionDocument.startViewTransition?.(() => {
        root.dataset.theme = next
        root.style.colorScheme = next
        setSetting('theme', next)
      })
    } else {
      setSetting('theme', next)
    }
  }

  return (
    <header
      className="glass-chrome drag relative z-40 flex h-[var(--titlebar-h)] shrink-0 items-center border-b border-[var(--divider)] px-4"
      onDoubleClick={() => api?.toggleMaximize()}
    >

      <div className="group/traffic drag-none flex items-center gap-2">
        <TrafficLight
          label={t('title.close')}
          color="bg-[#ff5f57]"
          onClick={() => api?.close()}
        >
          <X className="size-2" strokeWidth={3} />
        </TrafficLight>
        <TrafficLight
          label={t('title.minimize')}
          color="bg-[#febc2e]"
          onClick={() => api?.minimize()}
        >
          <Minus className="size-2" strokeWidth={3} />
        </TrafficLight>
        <TrafficLight
          label={maximized ? t('title.restore') : t('title.maximize')}
          color="bg-[#28c840]"
          onClick={() => api?.toggleMaximize()}
        >
          {maximized ? (
            <Minimize2 className="size-2" strokeWidth={3} />
          ) : (
            <Maximize2 className="size-2" strokeWidth={3} />
          )}
        </TrafficLight>
      </div>

      <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 text-[13px] font-medium text-[var(--text)]">
        Aeterna
      </span>

      <div className="drag-none ml-auto flex items-center gap-0.5">
        <IconButton
          label={theme === 'light' ? t('title.darkTheme') : t('title.lightTheme')}
          onClick={toggleTheme}
        >
          {theme === 'light' ? <Moon className="size-4" /> : <Sun className="size-4" />}
        </IconButton>
        <IconButton
          label={sounds ? t('title.soundOff') : t('title.soundOn')}
          onClick={() => {
            const next = !sounds
            setSetting('sounds', next)
            if (next) sfx.notify()
          }}
        >
          {sounds ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
        </IconButton>

        <IconButton
          label={t('title.checkUpdates')}
          onClick={() => {
            toast({ tone: 'info', title: t('title.checking') })
            void useUpdates.getState().check().catch(() => undefined)
          }}
        >
          <RefreshCw className="size-4" />
        </IconButton>
      </div>
    </header>
  )
}

function TrafficLight({
  children,
  label,
  color,
  onClick
}: {
  children: React.ReactNode
  label: string
  color: string
  onClick: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-no-global-motion
      onClick={onClick}
      onMouseEnter={() => sfx.hover()}
      className={clsx(
        'grid size-3 place-items-center rounded-full text-black/60 shadow-[inset_0_0_0_0.5px_rgba(0,0,0,0.12)] transition-[filter] duration-150 hover:brightness-110',
        color
      )}
    >
      <span className="opacity-0 transition-opacity duration-150 group-hover/traffic:opacity-100">
        {children}
      </span>
    </button>
  )
}
