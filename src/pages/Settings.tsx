import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Box,
  ExternalLink,
  FolderOpen,
  Info,
  KeyRound,
  Monitor,
  Music4,
  Palette,
  RefreshCw,
  RotateCcw
} from 'lucide-react'
import clsx from 'clsx'
import { PageHeader } from '@/components/common/PageHeader'
import { Input, Row, Segmented, Select, Toggle } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import HoldButton from '@/components/ui/HoldButton'
import { Logo } from '@/components/Logo'
import { ClientIdSettings } from '@/components/features/ClientIdSettings'
import { MemorySettings } from '@/components/features/MemorySettings'
import { SoundSettings } from '@/components/features/SoundSettings'
import { useSettings } from '@/store/settings'
import { useLanguage, useT } from '@/lib/i18n'
import { useLibrary } from '@/store/library'
import { useUi } from '@/store/ui'
import { dialogApi, discordApi, javaApi, shellApi } from '@/lib/api'
import type { DiscordStatus } from '../../electron/preload/index'
import { sfx } from '@/lib/sound'
import { LINKS } from '@/lib/links'
import { APP_VERSION } from '@/lib/version'
import type { JavaInfo } from '@/types'

import { T } from '@/lib/t'
type Tab = 'Оформление' | 'Интерфейс' | 'Звук' | 'Запуск' | 'Аккаунты' | 'О лаунчере'

const TABS: { id: Tab; icon: typeof Palette }[] = [
  { id: 'Оформление', icon: Palette },
  { id: 'Интерфейс', icon: Monitor },
  { id: 'Звук', icon: Music4 },
  { id: 'Запуск', icon: Box },
  { id: 'Аккаунты', icon: KeyRound },
  { id: 'О лаунчере', icon: Info }
]


const TAB_KEYS: Record<Tab, string> = {
  'Оформление': 'settings.appearance',
  'Интерфейс': 'settings.interface',
  'Звук': 'settings.sound',
  'Запуск': 'settings.startup',
  'Аккаунты': 'nav.accounts',
  'О лаунчере': 'settings.about'
}

export function Settings(): JSX.Element {
  const [active, setActive] = useState<Tab>('Оформление')
  const s = useSettings()
  const lang = useLanguage()
  const t = useT()
  const setSetting = useSettings((st) => st.set)
  const resetLibrary = useLibrary((l) => l.reset)
  const toast = useUi((u) => u.toast)

  const [javas, setJavas] = useState<JavaInfo[]>([])
  const [javaLoading, setJavaLoading] = useState(false)
  const [discord, setDiscord] = useState<DiscordStatus | null>(null)
  const [discordBusy, setDiscordBusy] = useState(false)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const sections = useRef<Partial<Record<Tab, HTMLElement | null>>>({})

  const scanJava = async (): Promise<void> => {
    setJavaLoading(true)
    try {
      const list = await javaApi.detect()
      setJavas(list)
      if (list.length === 0) {
        toast({
          tone: 'warn',
          title: t('settings.javaNotFound'),
          description: t('settings.javaNotFoundDesc')
        })
      }
    } finally {
      setJavaLoading(false)
    }
  }

  useEffect(() => {
    void scanJava()
    void discordApi.status().then(setDiscord)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])


  const goTo = (id: Tab): void => {
    sfx.click()
    setActive(id)
    const root = scrollRef.current
    const el = sections.current[id]
    if (!root || !el) return
    const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop
    root.scrollTo({ top, behavior: 'smooth' })
  }


  const onScroll = (): void => {
    const root = scrollRef.current
    if (!root) return
    const rootTop = root.getBoundingClientRect().top
    let current: Tab = TABS[0].id
    for (const t of TABS) {
      const el = sections.current[t.id]
      if (el && el.getBoundingClientRect().top - rootTop <= 28) current = t.id
    }
    setActive(current)
  }

  return (
    <div ref={scrollRef} onScroll={onScroll} className="h-full overflow-y-auto p-5">
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <div className="grid grid-cols-[212px_minmax(0,1fr)] gap-5">
        <nav className="sticky top-0 flex h-fit flex-col gap-1 self-start">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const selected = active === tab.id
            return (
              <motion.button
                data-no-global-motion
                key={tab.id}
                type="button"
                whileHover={{ x: 3, scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                onMouseEnter={() => sfx.hover()}
                onClick={() => goTo(tab.id)}
                className={clsx(
                  'relative flex h-10 items-center gap-2.5 rounded-[12px] px-3 text-[13px] font-medium transition-colors',
                  selected
                    ? 'text-[var(--text)]'
                    : 'text-[var(--text-dim)] hover:bg-white/5 hover:text-[var(--text)]'
                )}
              >
                {selected && (
                  <motion.span
                    layoutId="settings-tab"
                    className="absolute inset-0 -z-10 rounded-[12px] bg-white/8 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]"
                    transition={{ type: 'spring', stiffness: 620, damping: 34 }}
                  />
                )}
                <Icon className={clsx('size-[16px]', selected && 'text-[var(--accent-2)]')} />
                {t(TAB_KEYS[tab.id])}
              </motion.button>
            )
          })}
        </nav>

        <div className="panel overflow-hidden">

          <section
            ref={(el) => { sections.current['Оформление'] = el }}
            className="scroll-mt-4"
          >
            <SectionTitle title={t('settings.appearance')} hint={t('settings.appearanceHint')} />
            <Row
              title={t('settings.snow')}
              description={t('settings.snowDesc')}
            >
              <Toggle
                checked={s.snow}
                onChange={(v) => setSetting('snow', v)}
                label={t('settings.snow')}
              />
            </Row>

            <Row
              title={t('settings.animations')}
              description={t('settings.animationsDesc')}
            >
              <Toggle
                checked={s.animations}
                onChange={(v) => setSetting('animations', v)}
                label={t('settings.animations')}
              />
            </Row>
          </section>

          <div className="divider" />


          <section
            ref={(el) => { sections.current['Интерфейс'] = el }}
            className="scroll-mt-4"
          >
            <SectionTitle title={t('settings.interface')} hint={t('settings.interfaceHint')} />
            <Row
              title={t('settings.splash')}
              description={t('settings.splashDesc')}
            >
              <Toggle checked={s.splash} onChange={(v) => setSetting('splash', v)} label={t('settings.splash')} />
            </Row>

            <Row title={t('settings.language')} description={t('settings.languageDesc')}>
              <Segmented
                value={s.language}
                layoutId="settings-language"
                onChange={(v) => setSetting('language', v)}
                options={[
                  { value: 'ru', label: T('Русский') },
                  { value: 'en', label: 'English' }
                ]}
              />
            </Row>
          </section>

          <div className="divider" />


          <section
            ref={(el) => { sections.current['Звук'] = el }}
            className="scroll-mt-4"
          >
            <SoundSettings s={s} set={setSetting} />
          </section>

          <div className="divider" />


          <section
            ref={(el) => { sections.current['Запуск'] = el }}
            className="scroll-mt-4"
          >
            <SectionTitle title={t('settings.startup')} hint={t('settings.startupHint')} />

            <MemorySettings ram={s.ram} ramAuto={s.ramAuto} set={setSetting} />

            <Row
              title={t('settings.java')}
              description={t('settings.javaDesc')}
            >
              <div className="flex flex-col items-end gap-2">
                <div className="flex items-center gap-2">
                  <Select
                    className="w-[260px]"
                    value={s.javaPath}
                    onChange={(v) => setSetting('javaPath', v)}
                    options={[
                      { value: '', label: t('settings.javaAuto') },
                      ...javas.map((j) => ({
                        value: j.path,
                        label: `Java ${j.major} · ${j.version} · ${j.source}`
                      })),
                      ...(s.javaPath && !javas.some((j) => j.path === s.javaPath)
                        ? [{ value: s.javaPath, label: s.javaPath }]
                        : [])
                    ]}
                  />
                  <Button
                    variant="soft"
                    size="sm"
                    loading={javaLoading}
                    icon={<RefreshCw className="size-4" />}
                    onClick={() => void scanJava()}
                  >
                  {t('settings.find')}
                  </Button>
                </div>
                <Input
                  className="w-[260px]"
                  value={s.javaPath}
                  onChange={(e) => setSetting('javaPath', e.target.value)}
                  placeholder={T('Путь к исполняемому файлу Java')}
                />
                {javas.length > 0 && (
                  <span className="text-[11px] text-[var(--text-mute)]">
                    {t('settings.javaFound', { n: javas.length })}
                  </span>
                )}
              </div>
            </Row>

            <Row title={t('settings.gameFolder')} description={t('settings.gameFolderDesc')}>
              <div className="flex items-center gap-2">
                <span className="mono max-w-[240px] truncate rounded-[10px] bg-white/5 px-3 py-2 text-[11.5px] text-[var(--text-dim)]">
                  {s.gameDir || 'C:\\Minecraft\\aeterna'}
                </span>
                <Button
                  variant="soft"
                  size="sm"
                  icon={<FolderOpen className="size-4" />}
                  onClick={async () => {
                    const dir = await dialogApi.pickDirectory()
                    if (dir) {
                      setSetting('gameDir', dir)
                      toast({ tone: 'success', title: t('settings.folderUpdated') })
                    }
                  }}
                >
                  {t('settings.browse')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void shellApi.showItem(s.gameDir)}
                >
                  {t('settings.open')}
                </Button>
              </div>
            </Row>

            <Row
              title={t('settings.defaultVersion')}
              description={t('settings.defaultVersionDesc')}
            >
              <Input
                value={s.defaultVersion}
                onChange={(e) => setSetting('defaultVersion', e.target.value)}
                placeholder={T('например 1.21.11')}
                className="w-[200px]"
              />
            </Row>

            <Row
              title={t('settings.defaultLoader')}
              description={t('settings.defaultLoaderDesc')}
            >
              <Select
                className="w-[200px]"
                value={s.defaultLoader}
                onChange={(v) => setSetting('defaultLoader', v)}
                options={['Fabric', 'Forge', 'NeoForge', 'Quilt', 'Vanilla'].map((l) => ({
                  value: l,
                  label: l
                }))}
              />
            </Row>

            <div className="divider" />

            <Row title={t('settings.fullscreen')} description={t('settings.fullscreenDesc')}>
              <Toggle
                checked={s.fullscreen}
                onChange={(v) => setSetting('fullscreen', v)}
                label={t('settings.fullscreenToggle')}
              />
            </Row>

            <Row title={t('settings.windowSize')} description={t('settings.windowSizeDesc')}>
              <Segmented
                value={String(s.gameWidth)}
                options={[
                  { value: '1280', label: '1280×720' },
                  { value: '1440', label: '1440×900' },
                  { value: '1600', label: '1600×900' },
                  { value: '1920', label: '1920×1080' }
                ]}
                onChange={(v) => {
                  const width = Number(v)
                  setSetting('gameWidth', width)
                  setSetting('gameHeight', v === '1280' ? 720 : v === '1920' ? 1080 : 900)
                }}
                layoutId="win-size"
              />
            </Row>

            <Row
              title={t('settings.showConsole')}
              description={t('settings.showConsoleDesc')}
            >
              <Toggle
                checked={s.showConsole}
                onChange={(v) => setSetting('showConsole', v)}
                label={t('settings.gameConsole')}
              />
            </Row>
          </section>

          <div className="divider" />


          <section
            ref={(el) => { sections.current['Аккаунты'] = el }}
            className="scroll-mt-4"
          >
            <ClientIdSettings />
          </section>

          <div className="divider" />


          <section
            ref={(el) => { sections.current['О лаунчере'] = el }}
            className="scroll-mt-4"
          >
            <SectionTitle
              title="Aeterna"
              hint={t('settings.aboutVersion', { v: APP_VERSION })}
            />
            <Row title="Discord RPC" description={discord?.error || T('Показывать активность лаунчера в Discord')}>
              <Toggle checked={Boolean(discord?.enabled)} disabled={!discord || discordBusy} label="Discord RPC"
                onChange={(enabled) => {
                  setDiscordBusy(true)
                  void discordApi.connect(enabled).then((status) => {
                    setDiscord(status)
                    if (status.error) toast({ tone: 'error', title: 'Discord RPC', description: status.error })
                  }).finally(() => setDiscordBusy(false))
                }} />
            </Row>

            <div className="flex items-center gap-4 px-5 pb-5">
              <Logo size={56} />
              <div>
                <div className="text-[16px] font-medium tracking-[-0.02em]">Aeterna Launcher</div>
              </div>
            </div>

            <div className="divider" />

            <Row title={t('settings.updateChannel')} description={t('settings.updateChannelDesc')}>
              <Toggle
                checked={s.autoUpdate}
                onChange={(v) => setSetting('autoUpdate', v)}
                label={t('settings.autoUpdate')}
              />
            </Row>

            <Row title={t('settings.reset')} description={t('settings.resetDesc')}>
              <div className="flex items-center gap-2">
                <HoldButton
                  holdTime={1800}
                  doneLabel={t('settings.resetDone')}
                  size="sm"
                  icon={<RotateCcw className="size-4" />}
                  onHold={() => {
                    useSettings.getState().reset()
                    resetLibrary()
                    sfx.success()
                    toast({ tone: 'success', title: t('settings.settingsReset') })
                  }}
                >
                  {t('settings.holdToReset')}
                </HoldButton>
                <Button
                  variant="ghost"
                  size="sm"
                  iconRight={<ExternalLink className="size-3.5" />}
                  onClick={() => void window.aeterna?.shell.openExternal(LINKS.telegram)}
                >
                  {t('settings.channel')}
                </Button>
              </div>
            </Row>
          </section>
        </div>
      </div>
    </div>
  )
}

function SectionTitle({ title, hint }: { title: string; hint: string }): JSX.Element {
  return (
    <div className="px-5 pb-3 pt-5">
      <div className="h2">{title}</div>
      <div className="mt-0.5 text-[12px] text-[var(--text-mute)]">{hint}</div>
    </div>
  )
}
