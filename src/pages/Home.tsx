import { InstanceIcon } from '@/components/common/InstanceIcon'
import { CheckCircle2, Cpu, HardDrive, Layers, Play } from 'lucide-react'
import { SocialLinks } from '@/components/common/SocialLinks'
import { ReleaseNews } from '@/components/features/ReleaseNews'
import { CardSnow } from '@/components/common/CardSnow'
import { LogoMark } from '@/components/Logo'
import { Button } from '@/components/ui/Button'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import { useActiveAccount } from '@/store/accounts'
import { sfx } from '@/lib/sound'
import { formatGb } from '@/lib/memory'
import { useCurrentBuild } from '@/lib/useCurrentBuild'
import { useRamPlan } from '@/lib/useRamPlan'
import { useT } from '@/lib/i18n'

export function Home(): JSX.Element {
  const t = useT()
  const go = useUi((s) => s.go)
  const toast = useUi((s) => s.toast)
  const requestLaunch = useUi((s) => s.requestLaunch)
  const account = useActiveAccount()
  const gameDir = useSettings((s) => s.gameDir)
  const setSetting = useSettings((s) => s.set)
  const theme = useSettings((s) => s.theme)

  const main = useCurrentBuild()
  const ram = useRamPlan()
  const hasBuild = main.id !== 'empty'

  const play = (): void => {
    if (!account) {
      toast({
        tone: 'warn',
        title: t('home.accountNotChosen'),
        description: t('home.addLicense')
      })
      go('accounts')
      return
    }
    if (!hasBuild) {
      toast({
        tone: 'info',
        title: t('home.buildNotChosen'),
        description: t('home.createBuild')
      })
      go('builds')
      return
    }

    if (main.mcVersion && main.mcVersion !== '-') {
      setSetting('defaultVersion', main.mcVersion)
    }
    requestLaunch()
    go('play')
  }

  return (
    <div className="h-full overflow-y-auto xl:overflow-hidden">
      <div className="grid grid-cols-1 gap-5 p-5 xl:h-full xl:grid-cols-[minmax(0,1fr)_318px]">
        <div className="flex min-w-0 flex-col gap-5 xl:min-h-0">

          <div className="relative flex min-h-0 flex-1">
            <section className="glass-panel group relative isolate flex h-full w-full flex-col justify-center overflow-hidden rounded-[22px] p-7">

            {theme === 'dark' && (
              <>
                <div
                  className="torch pointer-events-none absolute inset-0 -z-10"
                  style={{
                    background:
                      'radial-gradient(96% 92% at 88% 104%, rgba(var(--accent-rgb),0.19), transparent 60%)'
                  }}
                />
                <div
                  className="torch pointer-events-none absolute inset-0 -z-10"
                  style={{
                    background:
                      'radial-gradient(150px circle at 87% 101%, rgba(var(--accent-rgb),0.4), transparent 74%)'
                  }}
                />
                <LogoMark
                  size={240}
                  className="pointer-events-none absolute -bottom-12 -right-8 -z-10 opacity-[0.07]"
                />
              </>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={
                  hasBuild
                    ? 'flex items-center gap-1.5 rounded-full bg-[rgba(var(--success-rgb),0.14)] px-2.5 py-1 text-[11px] font-medium text-[var(--success)]'
                    : 'flex items-center gap-1.5 rounded-full bg-white/6 px-2.5 py-1 text-[11px] font-medium text-[var(--text-dim)]'
                }
              >
                <span
                  className={
                    hasBuild
                      ? 'size-1.5 rounded-full bg-[var(--success)]'
                      : 'size-1.5 rounded-full bg-[var(--text-mute)]'
                  }
                />
                {hasBuild ? t('home.ready') : t('home.noBuild')}
              </span>
              {hasBuild && (
                <span className="eyebrow">
                  {main.mcVersion} · {main.loader}
                </span>
              )}
            </div>

            <div className="mt-3.5 flex items-center gap-3">
              {hasBuild && <InstanceIcon build={main} size={42} />}
              <h1 className="display min-w-0 truncate" title={main.name}>{main.name}</h1>
            </div>

            <p className="mt-2.5 max-w-[52ch] text-[13.5px] leading-relaxed text-[var(--text-dim)]">
              {main.description}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                variant="primary"
                icon={<Play className="size-4 fill-current" />}
                onClick={play}
              >
                {hasBuild ? t('home.play') : t('home.selectBuild')}
              </Button>
              {hasBuild && (
                <Button size="lg" variant="ghost" onClick={() => go('builds')}>
                  {t('home.allBuilds')}
                </Button>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-[var(--text-mute)]">
              <span className="flex items-center gap-1.5">
                <Layers className="size-3.5" />
                {main.mods === null
                  ? t('home.modsUnknown')
                  : main.mods === 1
                    ? t('home.modOne')
                    : t('home.modsMany', { n: main.mods })}
              </span>
              <span className="flex items-center gap-1.5">
                <Cpu className="size-3.5" />
                {formatGb(ram.current)} {t('home.gbAllocated')}
              </span>
              <span className="flex items-center gap-1.5">
                <HardDrive className="size-3.5" />
                {gameDir || 'C:\\Minecraft\\aeterna'}
              </span>
            </div>
            </section>
            <CardSnow id="home-hero" />
          </div>

          <div className="grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <QuickCard
              icon={<Layers className="size-[17px]" />}
              title={t('home.activeBuild')}
              value={hasBuild ? main.name : t('home.notSelected')}
              hint={
                hasBuild
                  ? `${main.mcVersion} · ${
                      main.mods === null
                        ? '-'
                        : main.mods === 1
                          ? t('home.modOne')
                          : t('home.modsMany', { n: main.mods })
                    }`
                  : t('home.createOrDownload')
              }
              onClick={() => go('builds')}
            />
            <QuickCard
              icon={<Cpu className="size-[17px]" />}
              title={t('home.memoryForGame')}
              value={formatGb(ram.current)}
              hint={t('home.launchOptions')}
              onClick={() => go('settings')}
            />
            <QuickCard
              icon={<CheckCircle2 className="size-[17px]" />}
              title={t('home.accountProfile')}
              value={account?.username ?? t('home.notSelected')}
              hint={account ? t('home.licenseActive') : t('home.addAccount')}
              onClick={() => go('accounts')}
            />
          </div>
        </div>


        <div className="flex flex-col gap-4 xl:min-h-0">
          <ReleaseNews />
          <div className="mt-auto shrink-0">
            <SocialLinks />
          </div>
        </div>
      </div>
    </div>
  )
}

function QuickCard({
  icon,
  title,
  value,
  hint,
  onClick
}: {
  icon: React.ReactNode
  title: string
  value: string
  hint: string
  onClick: () => void
}): JSX.Element {
  return (
    <div className="relative rounded-[16px]">
      <button
        type="button"
        onMouseEnter={() => sfx.hover()}
        onClick={onClick}
        className="card card-hover flex h-full w-full flex-col gap-3 rounded-[16px] p-4 text-left"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12.5px] font-medium text-[var(--text-dim)]">{title}</span>
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-white/7 text-[var(--text-dim)]">
            {icon}
          </span>
        </div>
        <span className="min-w-0">
          <span className="block truncate text-[19px] font-medium tracking-[-0.02em] text-[var(--text)]">
            {value}
          </span>
          <span className="mt-0.5 block truncate text-[11.5px] text-[var(--text-mute)]">{hint}</span>
        </span>
      </button>

      <CardSnow id={`quick-${title}`} />
    </div>
  )
}
