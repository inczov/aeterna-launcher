import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BarChart3,
  Bot,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  Home,
  Package,
  Plug,
  Settings as SettingsIcon,
  UserRound
} from 'lucide-react'
import clsx from 'clsx'
import type { LucideIcon } from 'lucide-react'
import { Logo, Spark, Wordmark } from '@/components/Logo'
import { useUi } from '@/store/ui'
import { useSettings } from '@/store/settings'
import { useUpdates } from '@/store/updates'
import { sfx } from '@/lib/sound'
import { APP_VERSION } from '@/lib/version'
import { useLanguage, tr } from '@/lib/i18n'
import type { PageId } from '@/types'

interface NavItem {
  id: PageId
  label: string
  icon: LucideIcon
  badge?: number

  dot?: boolean
}

export function Sidebar(): JSX.Element {
  const page = useUi((s) => s.page)
  const go = useUi((s) => s.go)
  const updateInfo = useUpdates((s) => s.info)
  const lang = useLanguage()
  const t = (key: string): string => tr(lang, key)
  const [collapsed, setCollapsed] = useState(false)

  const nav: NavItem[] = [
    { id: 'home', label: t('nav.home'), icon: Home },
    { id: 'builds', label: t('nav.builds'), icon: Package },
    { id: 'mods', label: t('nav.mods'), icon: Plug },
    { id: 'accounts', label: t('nav.accounts'), icon: UserRound },
    { id: 'stats', label: lang === 'ru' ? 'Статистика' : 'Statistics', icon: BarChart3 },
    { id: 'knowledge', label: t('nav.knowledge'), icon: BookOpen },
    { id: 'ai', label: t('nav.ai'), icon: Bot },
    {
      id: 'updates',
      label: t('nav.updates'),
      icon: CloudDownload,

      dot: Boolean(updateInfo)
    }
  ]

  return (
    <motion.aside
      data-collapsed={collapsed}
      animate={{ width: collapsed ? 64 : 240 }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      className="glass-chrome flex shrink-0 flex-col overflow-hidden border-r border-[var(--divider)]"
    >

      <div className="flex h-[58px] items-center gap-2.5 px-4">
        {collapsed ? (
          <button
            type="button"
            aria-label={t('nav.expand')}
            title={t('nav.expand')}
            onClick={() => setCollapsed(false)}
            onMouseEnter={() => sfx.hover()}
            className="grid size-[30px] shrink-0 place-items-center rounded-[10px] text-[var(--text)] transition-colors hover:bg-white/[0.08]"
          >
            <ChevronRight className="size-[18px]" strokeWidth={2.2} />
          </button>
        ) : (
          <Logo size={30} className="shrink-0" />
        )}
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              key="wordmark"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0, transition: { delay: 0.05 } }}
              exit={{ opacity: 0, x: -10, transition: { duration: 0.12 } }}
              className="grow"
            >
              <Wordmark size={17} />
            </motion.div>
          )}
        </AnimatePresence>
        {!collapsed && (
          <button
            type="button"
            aria-label={t('nav.collapse')}
            onClick={() => setCollapsed((v) => !v)}
            className="grid size-8 shrink-0 place-items-center rounded-[11px] text-[var(--text-mute)] transition-colors hover:bg-white/[0.07] hover:text-[var(--text)]"
          >
            <ChevronLeft className="size-4" />
          </button>
        )}
      </div>

      <nav className="flex min-h-0 flex-col gap-1 overflow-y-auto px-4">
        {nav.map((item, index) => (
          <NavButton
            key={item.id}
            item={item}
            index={index}
            collapsed={collapsed}
            active={page === item.id || (item.id === 'builds' && page === 'build')}
            onClick={() => go(item.id)}
          />
        ))}
      </nav>

      <div className="mx-4 my-4 h-px bg-[var(--divider)]" />

      <nav className="flex flex-col px-4">
        <NavButton
          item={{ id: 'settings', label: t('nav.settings'), icon: SettingsIcon }}
          index={nav.length}
          collapsed={collapsed}
          active={page === 'settings'}
          onClick={() => go('settings')}
        />
      </nav>

      <div className="grow" />

      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            key="footer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            className="px-5 pb-5 text-[12px] leading-snug text-[var(--text-mute)]"
          >
            Aeterna Launcher
            <br />
            <span>v{APP_VERSION}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  )
}

function NavButton({
  item,
  active,
  onClick,
  collapsed = false,
  index = 0
}: {
  item: NavItem
  active: boolean
  onClick: () => void
  collapsed?: boolean
  index?: number
}): JSX.Element {
  const Icon = item.icon
  const animations = useSettings((s) => s.animations)
  const [hovered, setHovered] = useState(false)
  const [tip, setTip] = useState({ x: 0, y: 0 })
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  const showTip = (): void => {
    sfx.hover()
    setHovered(true)
    const rect = buttonRef.current?.getBoundingClientRect()
    if (rect) setTip({ x: rect.right + 12, y: rect.top + rect.height / 2 })
  }

  return (
    <>
    <motion.button
      data-no-global-motion
      ref={buttonRef}
      type="button"
      onMouseEnter={showTip}
      onMouseLeave={() => setHovered(false)}
      onFocus={showTip}
      onBlur={() => setHovered(false)}
      whileHover={animations ? { scale: 1.04, x: 2 } : undefined}
      whileTap={animations ? { scale: 0.94 } : undefined}
      transition={{ type: 'spring', stiffness: 520, damping: 22 }}
      onClick={onClick}
      className={clsx(
        'group relative flex h-9 items-center gap-3 rounded-full text-sm transition-colors',
        collapsed ? 'justify-center px-0' : 'px-3.5',
        active ? 'text-[var(--text)]' : 'text-[var(--text-dim)] hover:text-[var(--text)]'
      )}
    >
      {active && (
        <>

          <motion.span
            layoutId="nav-active"
            className="absolute inset-0 -z-10 rounded-full bg-[linear-gradient(180deg,rgba(255,255,255,0.11),rgba(255,255,255,0.04))] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),inset_0_0_0_1px_rgba(255,255,255,0.09)]"
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          />
        </>
      )}

      <Icon className="size-[22px] shrink-0" strokeWidth={1.8} />
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.span
            key="label"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0, transition: { delay: index * 0.04, duration: 0.22 } }}
            exit={{ opacity: 0, x: -10, transition: { duration: 0.12 } }}
            className="nav-label grow truncate text-left"
          >
            {item.label}
          </motion.span>
        )}
      </AnimatePresence>

      {item.dot && <Spark size={9} className="shrink-0" />}

      {item.badge !== undefined && item.badge > 0 && (
        <span className="mono shrink-0 text-[var(--text-mute)]">{item.badge}</span>
      )}

    </motion.button>

    {typeof document !== 'undefined' &&
      createPortal(
        <AnimatePresence>
          {collapsed && hovered && (
            <motion.span
              initial={{ opacity: 0, x: -8, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -8, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 620, damping: 34 }}
              className="pointer-events-none fixed z-[200] -translate-y-1/2 rounded-[11px] border border-white/10 bg-black px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap text-white shadow-[0_12px_30px_-10px_rgba(0,0,0,0.9)]"
              style={{ left: tip.x, top: tip.y }}
            >
              {item.label}
            </motion.span>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  )
}
