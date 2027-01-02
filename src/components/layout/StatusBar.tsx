import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FolderOpen,
  Play,
  Search,
  Square,
  Trash2,
  UserRound,
  Wrench
} from 'lucide-react'
import { Popover } from '@/components/ui/Popover'
import { Modal } from '@/components/ui/Modal'
import HoldButton from '@/components/ui/HoldButton'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Controls'
import { Avatar } from '@/components/common/Avatar'
import { BuildTile, LOADER_ICON } from '@/components/common/BuildCard'
import { MicrosoftIcon } from '@/components/MicrosoftIcon'
import { useAccounts } from '@/store/accounts'
import { useInstances, useActiveInstance } from '@/store/instances'
import { useSettings } from '@/store/settings'
import { useUi, isGameRunning } from '@/store/ui'
import { useCurrentBuild } from '@/lib/useCurrentBuild'
import { shellApi, gameApi } from '@/lib/api'
import { sfx } from '@/lib/sound'
import { useT } from '@/lib/i18n'
import type { LoaderType } from '@/types'

export function StatusBar(): JSX.Element {
  const t = useT()
  const accounts = useAccounts((s) => s.accounts)
  const activeId = useAccounts((s) => s.activeId)
  const selectAccount = useAccounts((s) => s.select)
  const removeAccount = useAccounts((s) => s.remove)
  const go = useUi((s) => s.go)
  const openBuild = useUi((s) => s.openBuild)
  const toast = useUi((s) => s.toast)
  const requestLaunch = useUi((s) => s.requestLaunch)
  const launch = useUi((s) => s.launch)
  const main = useCurrentBuild()
  const gameDir = useSettings((s) => s.gameDir)
  const setSetting = useSettings((s) => s.set)
  const instances = useInstances((s) => s.instances)
  const refreshInstances = useInstances((s) => s.refresh)
  const activeInstance = useActiveInstance()

  const [query, setQuery] = useState('')
  const [victim, setVictim] = useState<string | null>(null)
  const [repairing, setRepairing] = useState(false)

  const account = accounts.find((a) => a.id === activeId) ?? accounts[0] ?? null
  const running = isGameRunning(launch.phase)
  const preparing = launch.phase === 'starting'

  const visibleBuilds = useMemo(() => {

    const own = instances.filter((b) => !b.legacy)
    const q = query.trim().toLowerCase()
    if (!q) return own
    return own.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.loader.toLowerCase().includes(q) ||
        b.versionId.includes(q)
    )
  }, [instances, query])

  const pickBuild = (id: string, versionId: string): void => {
    setSetting('activeInstance', id)
    if (versionId) setSetting('defaultVersion', versionId)
  }

  const play = (): void => {
    if (running) {
      void gameApi.stop().then((ok) => {
        if (!ok) toast({ tone: 'error', title: t('status.stopFailed') })
      })
      return
    }
    if (!account) {
      toast({
        tone: 'warn',
        title: t('home.accountNotChosen'),
        description: t('home.addLicense')
      })
      go('accounts')
      return
    }
    if (main.mcVersion && main.mcVersion !== '-') {
      setSetting('defaultVersion', main.mcVersion)
    }
    requestLaunch()
    go('play')
  }

  return (
    <footer className="glass-chrome relative z-40 flex min-h-[var(--statusbar-h)] shrink-0 items-center gap-3 border-t border-[var(--divider)] px-4 py-1.5">

      <Popover
        width={310}
        side="up"
        align="left"
        trigger={({ open, toggle }) => (
          <button
            type="button"
            onMouseEnter={() => sfx.hover()}
            onClick={() => {
              sfx.click()

              if (!open) void refreshInstances()
              toggle()
            }}
            className="flex items-center gap-2.5 rounded-[10px] py-1 pl-1 pr-2 transition-colors hover:bg-white/[0.06]"
          >
            <BuildTile build={main} size={32} />
            <motion.span
              key={`${main.id}-label`}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="text-left"
            >
              <span className="block max-w-[190px] truncate text-[13px] font-medium leading-tight text-[var(--text)]">
                {main.name}
              </span>
              <span className="block text-[11px] leading-tight whitespace-nowrap text-[var(--text-mute)]">
                {main.loader} · {main.mcVersion}
              </span>
            </motion.span>
            <ChevronDown className="size-4 shrink-0 text-[var(--text-mute)]" />
          </button>
        )}
      >
        {(close) => (
          <>
            <div className="p-1.5 pb-2">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('status.searchBuilds')}
                icon={<Search className="size-4" />}
                className="h-9"
              />
            </div>
            <div className="max-h-[290px] overflow-y-auto">
              {visibleBuilds.map((b) => (
                <motion.button
      data-no-global-motion
                  key={b.id}
                  type="button"
                  layout
                  whileTap={{ scale: 0.97 }}
                  onMouseEnter={() => sfx.hover()}
                  onClick={() => {
                    sfx.click()
                    pickBuild(b.id, b.versionId)
                    close()
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[10px] px-2 py-2 text-left transition-colors hover:bg-white/[0.08]"
                >
                  <span className="grid size-[26px] shrink-0 place-items-center overflow-hidden rounded-[6px] bg-white/[0.06]">
                    {b.iconUrl ? (
                      <img
                        src={b.iconUrl}
                        alt=""
                        loading="lazy"
                        className="size-[80%] rounded-[4px] object-contain"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    ) : b.iconBg && b.iconSymbol ? (
                      <>
                        <span
                          className="absolute size-full"
                          style={{ backgroundImage: `url('/icons/${b.iconBg}.png')`, backgroundSize: 'cover', backgroundPosition: 'center' }}
                        />
                        <img
                          src={`/icons/${b.iconSymbol}.png`}
                          alt=""
                          className="absolute size-[45%] object-contain"
                        />
                      </>
                    ) : (
                      <InstanceIcon loader={b.loader} />
                    )}
                  </span>
                  <span className="min-w-0 grow">
                    <span className="block truncate text-[13px] font-medium text-[var(--text)]">
                      {b.name}
                    </span>
                    <span className="block truncate text-[11px] text-[var(--text-mute)]">
                      {b.installed ? t('status.installed') : t('status.notInstalled')} · {b.loader} ·{' '}
                      {b.versionId || '-'}
                    </span>
                  </span>
                  <AnimatePresence>
                    {b.id === main.id && (
                      <motion.span
                        key="check"
                        initial={{ scale: 0, opacity: 0, rotate: -40 }}
                        animate={{ scale: 1, opacity: 1, rotate: 0 }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                        className="grid shrink-0 place-items-center"
                      >
                        <Check className="size-4 text-[var(--accent-2)]" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              ))}
              {visibleBuilds.length === 0 && (
                <div className="px-2 py-5 text-center text-[12px] text-[var(--text-mute)]">
                  {query ? t('status.nothingFound') : t('status.noBuilds')}
                </div>
              )}
            </div>
          </>
        )}
      </Popover>


      <Popover
        width={330}
        className="account-menu"
        side="up"
        align="left"
        trigger={({ toggle }) => (
          <button
            type="button"
            onMouseEnter={() => sfx.hover()}
            onClick={() => {
              sfx.click()
              toggle()
            }}
            className="flex items-center gap-2.5 rounded-[10px] py-1 pl-1 pr-2 transition-colors hover:bg-white/[0.06]"
          >
            {account ? (
              <>
                <Avatar
                  name={account.username}
                  size={28}
                  skinUrl={account.skinUrl}
                  skinId={account.id}
                />
                <span className="max-w-[150px] truncate text-[13px] font-medium text-[var(--text)]">
                  {account.username}
                </span>
              </>
            ) : (
              <>
                <span className="grid size-[30px] place-items-center rounded-[8px] bg-white/[0.06] text-[var(--text-dim)]">
                  <UserRound className="size-4" />
                </span>
                <span className="text-[13px] text-[var(--text-dim)]">{t('home.accountNotChosen')}</span>
              </>
            )}
            <ChevronDown className="size-4 shrink-0 text-[var(--text-mute)]" />
          </button>
        )}
      >
        {(close) => (
          <>
            <div className="flex items-center gap-3 px-2.5 py-2">
              <div className="min-w-0 grow">
                <div className="text-[13px] font-medium text-[var(--text)]">
                  {t('status.accountForLaunch')}
                </div>
                <div className="truncate text-[11.5px] text-[var(--text-mute)]">
                  {account?.username ?? t('status.noneSelected')}
                </div>
              </div>
              {account && (
                <button
                  type="button"
                  title={t('status.removeFromList')}
                  onMouseEnter={() => sfx.hover()}
                  onClick={() => {
                    sfx.click()
                    close()
                    setVictim(account.id)
                  }}
                  className="grid size-8 shrink-0 place-items-center rounded-[10px] text-[var(--text-dim)] transition-colors hover:bg-white/[0.08] hover:text-[var(--danger)]"
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>

            <div className="my-1 h-px bg-[var(--stroke)]" />

            <div className="account-rows">
              {accounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onMouseEnter={() => sfx.hover()}
                  onClick={() => {
                    sfx.click()
                    void selectAccount(a.id)
                    close()
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[12px] px-2 py-2 text-left transition-colors hover:bg-white/[0.08]"
                >
                  <Avatar name={a.username} size={30} skinUrl={a.skinUrl} skinId={a.id} />
                  <span className="min-w-0 grow">
                    <span className="block truncate text-[13px] font-medium text-[var(--text)]">
                      {a.username}
                    </span>
                    <span className="block text-[11px] text-[var(--text-mute)]">
                      {a.id === activeId ? t('status.active') : t('home.notSelected')} ·{' '}
                      {a.offline ? t('status.local') : 'Microsoft'}
                    </span>
                  </span>
                  {a.id === activeId && <Check className="size-4 shrink-0 text-[var(--accent-2)]" />}
                </button>
              ))}
              {accounts.length === 0 && (
                <div className="px-2 py-5 text-center text-[12px] text-[var(--text-mute)]">
                  {t('status.noAccounts')}                </div>
              )}
            </div>

            <div className="my-1 h-px bg-[var(--stroke)]" />

            <button
              type="button"
              onMouseEnter={() => sfx.hover()}
              onClick={() => {
                sfx.click()
                close()
                go('accounts')
              }}
              className="flex w-full items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-left text-[13px] text-[var(--text-dim)] transition-colors hover:bg-white/[0.08]"
            >
              <span className="grid size-5 place-items-center rounded-[5px] bg-white/[0.08]">
                <MicrosoftIcon className="size-3.5" />
              </span>
              {t('status.addMinecraft')}
            </button>

            <button
              type="button"
              onMouseEnter={() => sfx.hover()}
              onClick={() => {
                sfx.click()
                close()
                go('accounts')
              }}
              className="flex w-full items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-left text-[13px] text-[var(--text-dim)] transition-colors hover:bg-white/[0.08]"
            >
              <span className="grid size-5 place-items-center rounded-[5px] bg-white/[0.08]">
                <UserRound className="size-3" />
              </span>
              {t('status.addOffline')}
            </button>
          </>
        )}
      </Popover>


      <AnimatePresence>
        {preparing && launch.progress > 0 && (
          <motion.div
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 260 }}
            exit={{ opacity: 0, width: 0 }}
            transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
            className="overflow-hidden"
          >
            <div className="w-[260px]">
              <div className="mb-1 flex justify-between text-[11px] text-[var(--text-dim)]">
                <span className="truncate">{launch.task}</span>
                <span className="tabular-nums">{Math.round(launch.progress * 100)}%</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-[var(--stroke)]">
                <motion.div
                  className="h-full rounded-full bg-[var(--accent)]"
                  animate={{ width: `${launch.progress * 100}%` }}
                  transition={{ ease: 'easeOut', duration: 0.4 }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grow" />


      <div className="ml-2 flex items-center gap-2 border-l border-[var(--divider)] pl-3">
        <div className="flex items-center overflow-hidden rounded-[10px] bg-[var(--btn-primary-bg)] shadow-[var(--shadow-sm)]">
          <button
            type="button"
            onMouseEnter={() => sfx.hover()}
            onClick={() => {
              sfx.click()
              play()
            }}
            className="flex h-11 items-center gap-2.5 px-5 text-[15px] font-medium text-[var(--btn-primary-fg)] transition-colors hover:bg-[var(--btn-primary-hover)]"
          >
            {running ? (
              <Square className="size-[17px] fill-current" />
            ) : (
              <Play className="size-[17px]" />
            )}
            {running ? t('status.stop') : t('home.play')}
          </button>

          <Popover
            width={250}
            side="up"
            align="right"
            trigger={({ toggle }) => (
              <button
                type="button"
                title={t('status.buildActions')}
                onMouseEnter={() => sfx.hover()}
                onClick={() => {
                  sfx.click()
                  toggle()
                }}
                className="grid h-11 w-11 shrink-0 place-items-center border-l border-black/20 text-[var(--btn-primary-fg)] transition-colors hover:bg-[var(--btn-primary-hover)]"
              >
                <ChevronUp className="size-4" />
              </button>
            )}
          >
            {(close) => (
              <>
                <ActionRow
                  icon={<ExternalLink className="size-4" />}
                  label={t('status.openBuildPage')}
                  onClick={() => {
                    close()


                    if (activeInstance) openBuild(activeInstance.id)
                    else go('builds')
                  }}
                />
                <ActionRow
                  icon={<FolderOpen className="size-4" />}
                  label={t('status.openBuildFolder')}
                  onClick={() => {
                    close()


                    const dir = activeInstance?.dir ?? gameDir
                    void shellApi.showItem(dir)
                  }}
                />
                <ActionRow
                  icon={<Wrench className="size-4" />}
                  label={repairing ? t('status.repairing') : t('status.repair')}
                  busy={repairing}
                  onClick={() => {
                    close()
                    if (!activeInstance || repairing) return
                    setRepairing(true)
                    void gameApi
                      .repairInstance(gameDir, activeInstance.id)
                      .then((result) => {
                        if (result.ok) {
                          toast({ tone: 'success', title: t('status.buildRepaired') })
                          void refreshInstances()
                        } else {
                          toast({
                            tone: 'error',
                            title: t('status.repairFailed'),
                            description: result.message
                          })
                        }
                      })
                      .finally(() => setRepairing(false))
                  }}
                />
              </>
            )}
          </Popover>
        </div>
      </div>

      <Modal
        open={Boolean(victim)}
        onClose={() => setVictim(null)}
        title={t('status.deleteAccount')}
        description={`${accounts.find((a) => a.id === victim)?.username ?? ''} ${t('status.deleteAccountDesc')}`}
        width={420}
        footer={
          <>
            <Button variant="ghost" onClick={() => setVictim(null)}>
              {t('status.cancel')}
            </Button>
            <HoldButton
              holdTime={1800}
              doneLabel={t('status.deleted')}
              icon={<Trash2 className="size-4" />}
              onHold={() => {
                if (victim) void removeAccount(victim)
                setVictim(null)
                toast({ tone: 'info', title: t('status.accountDeleted') })
              }}
            >
              {t('status.holdToDelete')}
            </HoldButton>
          </>
        }
      >
        <div />
      </Modal>
    </footer>
  )
}


function InstanceIcon({ loader }: { loader: LoaderType }): JSX.Element {
  const Icon = LOADER_ICON[loader] ?? Box
  return <Icon className="size-3.5 text-[var(--text-dim)]" />
}

function ActionRow({
  icon,
  label,
  busy = false,
  onClick
}: {
  icon: React.ReactNode
  label: string

  busy?: boolean
  onClick: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      disabled={busy}
      onMouseEnter={() => sfx.hover()}
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13px] text-[var(--text-dim)] transition-colors hover:bg-white/[0.08] disabled:pointer-events-none disabled:opacity-60"
    >
      <span className="text-[var(--text-dim)]">{icon}</span>
      {label}
    </button>
  )
}
