import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useT } from '@/lib/i18n'
import {
  AlertTriangle,
  Check,
  ExternalLink,
  KeyRound,
  Layers,
  MoreVertical,
  Play,
  RefreshCw,
  RotateCw,
  Shield,
  ShieldOff,
  Trash2,
  Upload,
  UserPlus,
  UserRound,
  ZoomIn
} from 'lucide-react'
import clsx from 'clsx'
import { PageHeader, EmptyState } from '@/components/common/PageHeader'
import { Avatar, StatusDot } from '@/components/common/Avatar'
import { CardSnow } from '@/components/common/CardSnow'
import { ImageZoom } from '@/components/common/ImageZoom'
import skinBg from '@/assets/skin-bg.mp4'
import { Button, IconButton } from '@/components/ui/Button'
import { Menu } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Modal'
import HoldButton from '@/components/ui/HoldButton'
import { AddAccountModal } from '@/components/features/AddAccountModal'
import type { SkinAnim } from '@/components/features/SkinPreview'
import { useAccounts } from '@/store/accounts'
import { useUi } from '@/store/ui'
import { accountsApi, shellApi, type ProfileResult } from '@/lib/api'
import { renderCapeThumb, renderSkinThumb } from '@/lib/skinthumb'
import { sfx } from '@/lib/sound'

import { T } from '@/lib/t'
const SkinPreview = lazy(() =>
  import('@/components/features/SkinPreview').then((m) => ({ default: m.SkinPreview }))
)
const PROFILE_FRESH_MS = 5 * 60_000

const ANIMS: { key: SkinAnim; label: string }[] = [
  { key: 'idle', label: 'Idle' },
  { key: 'walk', label: T('Ходьба') },
  { key: 'run', label: T('Бег') },
  { key: 'fly', label: T('Полёт') },
  { key: 'swing', label: T('Взмах') },
  { key: 'sneak', label: T('Присед') },
  { key: 'punch', label: T('Удар') },
  { key: 'swim', label: T('Плавание') },
  { key: 'none', label: T('Без анимации') }
]

const isActiveState = (state: string | undefined): boolean =>
  (state ?? '').toUpperCase() === 'ACTIVE'

function MsLogo(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
      <path fill="#f25022" d="M0 0h7.5v7.5H0z" />
      <path fill="#7fba00" d="M8.5 0H16v7.5H8.5z" />
      <path fill="#00a4ef" d="M0 8.5h7.5V16H0z" />
      <path fill="#ffb900" d="M8.5 8.5H16V16H8.5z" />
    </svg>
  )
}

export function Accounts(): JSX.Element {
  const t = useT()
  const accounts = useAccounts((s) => s.accounts)
  const activeId = useAccounts((s) => s.activeId)
  const loading = useAccounts((s) => s.loading)
  const refresh = useAccounts((s) => s.refresh)
  const select = useAccounts((s) => s.select)
  const remove = useAccounts((s) => s.remove)
  const relogin = useAccounts((s) => s.relogin)
  const go = useUi((s) => s.go)
  const toast = useUi((s) => s.toast)

  const [adding, setAdding] = useState<'ms' | 'local' | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [relogging, setRelogging] = useState<string | null>(null)

  const [profiling, setProfiling] = useState<string | null>(null)
  const [capeBusy, setCapeBusy] = useState<string | null>(null)
  const [skinBusy, setSkinBusy] = useState<string | null>(null)
  const [uploading, setUploading] = useState<'classic' | 'slim' | null>(null)

  const [anim, setAnim] = useState<SkinAnim>('idle')
  const [second, setSecond] = useState(true)
  const [base, setBase] = useState(true)
  const [capeVisible, setCapeVisible] = useState(true)
  const [autoRotate, setAutoRotate] = useState(true)

  const [skinThumbs, setSkinThumbs] = useState<Record<string, string>>({})
  const [capeThumbs, setCapeThumbs] = useState<Record<string, string>>({})

  const profileRequested = useRef<string | null>(null)

  useEffect(() => {
    void refresh()
  }, [refresh])

  const victim = accounts.find((a) => a.id === removing) ?? null
  const current = accounts.find((a) => a.id === activeId) ?? accounts[0] ?? null

  const meta = current?.profileMetadata
  const skins = meta?.skins ?? []
  const capes = meta?.capes ?? []
  const activeCape = capes.find((c) => isActiveState(c.state)) ?? null
  const busy = profiling !== null || capeBusy !== null || skinBusy !== null || uploading !== null

  const currentId = current?.id
  const profileStamp = current?.profileFetchedAt ?? 0
  useEffect(() => {
    if (!currentId || current?.offline) return
    let alive = true
    void (async () => {


      const skinJobs = skins.map(async (skin) => {
        try {
          const thumb = await renderSkinThumb(skin.url, skin.variant?.toLowerCase() === 'slim')
          if (alive) {
            setSkinThumbs((prev) => (prev[skin.id] ? prev : { ...prev, [skin.id]: thumb }))
          }
        } catch {
        }
      })
      const capeJobs = capes.map(async (cape) => {
        try {
          const thumb = await renderCapeThumb(cape.url)
          if (alive) {
            setCapeThumbs((prev) => (prev[cape.id] ? prev : { ...prev, [cape.id]: thumb }))
          }
        } catch {
        }
      })
      await Promise.all([...skinJobs, ...capeJobs])
    })()
    return () => {
      alive = false
    }
  }, [currentId, profileStamp])

  useEffect(() => {
    if (!current || current.offline) return
    const fresh =
      Boolean(current.profileMetadata) &&
      Date.now() - (current.profileFetchedAt ?? 0) < PROFILE_FRESH_MS
    if (fresh || profileRequested.current === current.id) return

    profileRequested.current = current.id
    setProfiling(current.id)
    void accountsApi
      .refreshProfile(current.id)
      .then((res) => {
        if (res.ok) void refresh(true)
        else toast({ tone: 'error', title: T('Не удалось загрузить профиль'), description: res.message })
      })
      .finally(() => setProfiling(null))
  }, [current, refresh, toast])

  const applyProfileResult = (result: ProfileResult, okTitle: string): void => {
    if (result.ok) {
      sfx.success()
      void refresh(true)
      toast({ tone: 'success', title: okTitle })
    } else {
      sfx.error()
      toast({ tone: 'error', title: T('Не получилось'), description: result.message })
    }
  }

  const doRefreshProfile = async (id: string): Promise<void> => {
    setProfiling(id)
    const res = await accountsApi.refreshProfile(id)
    setProfiling(null)
    applyProfileResult(res, T('Профиль обновлён'))
  }

  const doSetCape = async (id: string, capeId: string | null): Promise<void> => {
    setCapeBusy(capeId ?? 'none')
    const res = await accountsApi.setCape(id, capeId)
    setCapeBusy(null)
    applyProfileResult(res, res.ok && !capeId ? T('Плащ снят') : T('Плащ обновлён'))
  }

  const doSetSkin = async (id: string, skinId: string): Promise<void> => {
    setSkinBusy(skinId)
    const res = await accountsApi.setActiveSkin(id, skinId)
    setSkinBusy(null)
    applyProfileResult(res, T('Активный скин обновлён'))
  }

  const doUpload = async (id: string, variant: 'classic' | 'slim'): Promise<void> => {
    setUploading(variant)
    const res = await accountsApi.uploadSkin(id, variant)
    setUploading(null)

    if (res.ok) applyProfileResult(res, T('Скин загружен'))
    else if (res.message !== T('Файл не выбран')) {
      sfx.error()
      toast({ tone: 'error', title: T('Не удалось загрузить скин'), description: res.message })
    }
  }

  const doRelogin = async (id: string): Promise<void> => {
    setRelogging(id)
    const result = await relogin(id)
    setRelogging(null)
    if (result.ok) {
      sfx.success()
      toast({ tone: 'success', title: T('Токен обновлён'), description: T('Аккаунт снова активен') })
    } else {
      sfx.error()
      toast({
        tone: 'error',
        title: T('Не удалось обновить токен'),
        description: result.message ?? T('Войди заново через «Добавить аккаунт»')
      })
    }
  }


  const animItems = ANIMS.map((a) => ({
    key: `anim-${a.key}`,
    label: a.label,
    icon: <Play className="size-[15px]" />,
    active: anim === a.key,
    onSelect: () => {
      sfx.click()
      setAnim(a.key)
    }
  }))


  const layerItems = [
    {
      key: 'base',
      label: T('Основа'),
      icon: <Check className="size-[15px]" />,
      active: base,
      onSelect: () => {
        sfx.click()
        setBase((v) => !v)
      }
    },
    {
      key: 'second',
      label: T('Второй слой'),
      icon: <Check className="size-[15px]" />,
      active: second,
      onSelect: () => {
        sfx.click()
        setSecond((v) => !v)
      }
    },
    ...(current && !current.offline
      ? [
          {
            key: 'cape',
            label: T('Плащ'),
            icon: <Shield className="size-[15px]" />,
            active: capeVisible,
            onSelect: () => {
              sfx.click()
              setCapeVisible((v) => !v)
            }
          }
        ]
      : [])
  ]

  const headerActions = (
    <>
      <Button
        variant="primary"
        size="sm"
        icon={<MsLogo />}
        onClick={() => {
          sfx.open()
          setAdding('ms')
        }}
      >{T('Добавить аккаунт')}</Button>
      <Button
        variant="soft"
        size="sm"
        icon={<UserRound className="size-4" />}
        onClick={() => {
          sfx.open()
          setAdding('local')
        }}
      >{T('Offline-аккаунт')}</Button>
    </>
  )

  return (
    <div className="h-full overflow-y-auto p-5">
      <PageHeader
        title={t('page.accounts.title')}
        subtitle={
          accounts.length
            ? T('{length} аккаунтов · вход по лицензии Microsoft', { length: accounts.length })
            : T('Вход по лицензии Microsoft')
        }
        actions={headerActions}
      />

      {loading && accounts.length === 0 ? (
        <div className="card h-[220px] bg-white/[0.05]" />
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={<UserPlus className="size-6" />}
          title={T('Аккаунтов пока нет')}
          description={T('Добавь Microsoft-аккаунт с лицензией Minecraft: Java Edition - он станет активным профилем для запуска игры.')}
          action={
            <Button variant="primary" size="sm" onClick={() => setAdding('ms')}>{T('Добавить аккаунт')}</Button>
          }
        />
      ) : (
        <>

          <div className="mb-4 flex flex-wrap gap-2">
            {accounts.map((a) => {
              const active = a.id === current?.id
              return (
                <button
                  key={a.id}
                  type="button"
                  onMouseEnter={() => sfx.hover()}
                  onClick={() => {
                    sfx.click()
                    void select(a.id)
                  }}
                  className={
                    active
                      ? 'flex items-center gap-2.5 rounded-[12px] bg-white/8 py-1.5 pl-1.5 pr-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]'
                      : 'flex items-center gap-2.5 rounded-[12px] py-1.5 pl-1.5 pr-3 transition-colors hover:bg-white/6'
                  }
                >
                  <Avatar name={a.username} size={30} skinUrl={a.skinUrl} skinId={a.id} />
                  <span className="text-left">
                    <span className="block max-w-[160px] truncate text-[13px] font-medium text-[var(--text)]">
                      {a.username}
                    </span>
                    <span className="flex items-center gap-1 text-[10.5px] leading-tight text-[var(--text-mute)]">
                      {a.offline ? 'Offline' : 'Microsoft'}
                      {!a.offline && <Check className="size-3 text-[var(--success)]" />}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>


          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(280px,320px),1fr]">

            <div className="relative">
              <section className="panel relative h-[340px] overflow-hidden">

                <div className="absolute inset-0 overflow-hidden bg-[#dfe6ee]">
                  <video
                    src={skinBg}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="auto"
                    disablePictureInPicture
                    aria-hidden="true"
                    className="skin-video absolute inset-0 h-full w-full object-cover object-[50%_58%]"
                    onEnded={(e) => {
                      e.currentTarget.currentTime = 0
                      void e.currentTarget.play().catch(() => undefined)
                    }}
                    onLoadedMetadata={(e) => {
                      const el = e.currentTarget
                      el.playbackRate = 0.8
                      void el.play().catch(() => undefined)
                    }}
                  />

                  <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.34),rgba(255,255,255,0)_46%)]" />
                  <div className="absolute inset-0 bg-[radial-gradient(118%_80%_at_50%_102%,rgba(92,106,124,0.26),rgba(92,106,124,0)_70%)]" />
                </div>

                <div className="absolute bottom-[7%] left-1/2 h-5 w-40 -translate-x-1/2 rounded-full bg-[rgba(52,62,76,0.3)] blur-md" />

                <Suspense fallback={null}>
                  <SkinPreview
                    fill
                    skinUrl={current.skinUrl}
                    capeUrl={activeCape?.url ?? null}
                    capeVisible={capeVisible}
                    anim={anim}
                    base={base}
                    second={second}
                    autoRotate={autoRotate}
                  />
                </Suspense>


                <button
                  type="button"
                  title={T('Автоповорот')}
                  onMouseEnter={() => sfx.hover()}
                  onClick={() => {
                    sfx.click()
                    setAutoRotate((v) => !v)
                  }}
                  className={clsx(
                    'absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)] backdrop-blur-md transition-colors',
                    autoRotate
                      ? 'bg-[var(--text)] text-[var(--bg)] hover:bg-white'
                      : 'bg-black/40 text-[var(--text)] hover:bg-black/55'
                  )}
                >
                  <RotateCw className="size-4" />
                </button>


                <div className="absolute bottom-3 left-3 z-10">
                  <Menu
                    width={190}
                    side="up"
                    align="left"
                    items={animItems}
                    trigger={({ toggle }) => (
                      <button
                        type="button"
                        title={T('Анимация')}
                        onMouseEnter={() => sfx.hover()}
                        onClick={() => {
                          sfx.click()
                          toggle()
                        }}
                        className="grid size-9 place-items-center rounded-full bg-black/45 text-[var(--text)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)] backdrop-blur-md transition-colors hover:bg-black/60"
                      >
                        <Play className="size-4 fill-current" />
                      </button>
                    )}
                  />
                </div>


                <div className="absolute bottom-3 left-14 z-10">
                  <Menu
                    width={200}
                    side="up"
                    align="left"
                    items={layerItems}
                    trigger={({ toggle }) => (
                      <button
                        type="button"
                        title={T('Слои')}
                        onMouseEnter={() => sfx.hover()}
                        onClick={() => {
                          sfx.click()
                          toggle()
                        }}
                        className="grid size-9 place-items-center rounded-full bg-black/45 text-[var(--text)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)] backdrop-blur-md transition-colors hover:bg-black/60"
                      >
                        <Layers className="size-4" />
                      </button>
                    )}
                  />
                </div>
              </section>
              <CardSnow id="accounts-scene" />
            </div>


            <div className="space-y-4">
              <section className="panel p-3.5">
                <div className="flex items-start gap-3.5">
                  <div className="relative">
                    <Avatar
                      name={current.username}
                      size={48}
                      ring
                      skinUrl={current.skinUrl}
                      skinId={current.id}
                    />
                    <StatusDot tone={current.needsRelogin ? 'warn' : 'success'} />
                  </div>

                  <div className="min-w-0 grow">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[16px] font-medium tracking-[-0.02em] text-[var(--text)]">
                        {current.username}
                      </span>
                      <span className="rounded-[6px] bg-white/8 px-1.5 py-[2px] text-[10.5px] font-medium text-[var(--text-dim)]">
                        {current.offline ? 'Offline' : 'Microsoft'}
                      </span>
                      {current.id === activeId && (
                        <span className="rounded-[6px] bg-[rgba(var(--accent-rgb),0.16)] px-1.5 py-[2px] text-[10px] font-medium text-[var(--accent-2)]">{T('Активный')}</span>
                      )}
                    </div>

                    <div
                      className={clsx(
                        'mt-1.5 flex items-center gap-1.5 text-[11.5px]',
                        current.needsRelogin
                          ? 'text-[var(--warn)]'
                          : current.offline
                            ? 'text-[var(--text-dim)]'
                            : 'text-[var(--text-mute)]'
                      )}
                    >
                      {current.needsRelogin ? (
                        <>
                          <AlertTriangle className="size-3.5" />{T('Токен истёк - обнови его кнопкой ниже')}</>
                      ) : current.offline ? (
                        <>
                          <UserRound className="size-3.5" />{T('Серверы без проверки лицензии')}</>
                      ) : (
                        <>
                          <Check className="size-3.5 text-[var(--success)]" />{T('Лицензия активна')}</>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <Menu
                      width={210}
                      items={[
                        {
                          key: 'play',
                          label: T('Запустить от аккаунта'),
                          icon: <Play className="size-[15px]" />,
                          onSelect: () => {
                            void select(current.id)
                            go('play')
                          }
                        },
                        {
                          key: 'del',
                          label: T('Удалить аккаунт'),
                          icon: <Trash2 className="size-[15px]" />,
                          danger: true,
                          separatorBefore: true,
                          onSelect: () => setRemoving(current.id)
                        }
                      ]}
                      trigger={({ toggle }) => (
                        <IconButton label={T('Меню')} className="size-8" onClick={toggle}>
                          <MoreVertical className="size-4" />
                        </IconButton>
                      )}
                    />
                  </div>
                </div>


                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {current.id === activeId ? (
                    <Button
                      variant="soft"
                      size="sm"
                      disabled
                      icon={<Check className="size-4 text-[var(--success)]" />}
                    >{T('Активный')}</Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Check className="size-4" />}
                      onClick={() => {
                        void select(current.id)
                        sfx.success()
                        toast({ tone: 'success', title: T('Аккаунт {username} выбран', { username: current.username }) })
                      }}
                    >{T('Сделать активным')}</Button>
                  )}

                  {!current.offline &&
                    (current.needsRelogin ? (
                      <Button
                        variant="primary"
                        size="sm"
                        loading={relogging === current.id}
                        icon={<KeyRound className="size-4" />}
                        onClick={() => void doRelogin(current.id)}
                      >{T('Обновить токен')}</Button>
                    ) : (
                      <Button
                        variant="soft"
                        size="sm"
                        loading={profiling === current.id}
                        icon={<RefreshCw className="size-4" />}
                        onClick={() => void doRefreshProfile(current.id)}
                      >{T('Обновить профиль')}</Button>
                    ))}

                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Trash2 className="size-4" />}
                    onClick={() => setRemoving(current.id)}
                  >{T('Удалить')}</Button>
                </div>
                <CardSnow id="accounts-card" />
              </section>


              {current.offline && (
                <div className="flex items-start gap-2.5 rounded-[12px] bg-white/5 p-3.5">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--warn)]" />
                  <p className="text-[12px] leading-relaxed text-[var(--text-dim)]">{T('Управление внешним видом доступно только для Microsoft Minecraft аккаунтов.')}</p>
                </div>
              )}


              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">

              {!current.offline && (
                <section className="panel p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-[14px] font-medium tracking-[-0.01em] text-[var(--text)]">{T('Скины')}<span className="ml-2 rounded-[6px] bg-white/8 px-1.5 py-[2px] text-[11px] font-medium text-[var(--text-dim)]">
                        {skins.length}
                      </span>
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <IconButton
                        label={T('Изменить на minecraft.net')}
                        className="size-8"
                        onClick={() => void shellApi.open('https://minecraft.net/skin')}
                      >
                        <ExternalLink className="size-4" />
                      </IconButton>
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={uploading === 'classic'}
                        icon={<Upload className="size-4" />}
                        onClick={() => void doUpload(current.id, 'classic')}
                      >
                        Classic
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={uploading === 'slim'}
                        icon={<Upload className="size-4" />}
                        onClick={() => void doUpload(current.id, 'slim')}
                      >
                        Slim
                      </Button>
                    </div>
                  </div>

                  {skins.length === 0 ? (
                    <p className="mt-3 text-[12.5px] text-[var(--text-mute)]">
                      {profiling === current.id
                        ? T('Загружаем профиль Minecraft…')
                        : !current.profileMetadata
                          ? T('Профиль ещё не загружен. Нажмите «Обновить профиль».')
                          : T('В профиле пока нет сохранённых скинов.')}
                    </p>
                  ) : (
                    <div className="mt-2.5 grid grid-cols-4 gap-1.5 sm:grid-cols-5">
                      {skins.map((skin) => {
                        const on = isActiveState(skin.state)
                        return (
                          <button
                            key={skin.id}
                            type="button"
                            disabled={busy}
                            onMouseEnter={() => sfx.hover()}
                            onClick={() => {
                              sfx.click()
                              void doSetSkin(current.id, skin.id)
                            }}
                            className={clsx(
                              'rounded-[10px] p-1.5 text-left transition-colors disabled:opacity-60',
                              on
                                ? 'bg-[rgba(var(--accent-rgb),0.12)] shadow-[inset_0_0_0_1px_var(--accent)]'
                                : 'bg-white/5 hover:bg-white/8'
                            )}
                          >
                            <div className="relative grid h-12 place-items-center overflow-hidden">
                              {skinThumbs[skin.id] ? (
                                <img
                                  src={skinThumbs[skin.id]}
                                  alt=""
                                  draggable={false}
                                  className="h-12 w-auto [image-rendering:pixelated]"
                                />
                              ) : (
                                <img
                                  src={skin.url}
                                  alt=""
                                  draggable={false}
                                  className="h-12 w-auto opacity-70 [image-rendering:pixelated]"
                                />
                              )}

                              <ImageZoom
                                src={skin.url}
                                pixelated
                                bare
                                className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/55 text-[var(--text-dim)] transition-colors hover:bg-black/75 hover:text-[var(--text)]"
                              >
                                <ZoomIn className="size-3.5" />
                              </ImageZoom>
                            </div>
                            <div className="mono mt-1 truncate text-[10px] text-[var(--text-dim)]">
                              {skin.id}
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-1">
                              <span className="rounded-[6px] bg-white/8 px-1.5 py-[2px] text-[9.5px] font-medium text-[var(--text-dim)]">
                                {skin.variant ?? 'classic'}
                              </span>
                              {skinBusy === skin.id ? (
                                <RefreshCw className="size-4 animate-spin text-[var(--accent-2)]" />
                              ) : (
                                on && <Check className="size-4 text-[var(--accent-2)]" />
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </section>
              )}


              {!current.offline && (
                <section className="panel p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-[14px] font-medium tracking-[-0.01em] text-[var(--text)]">{T('Плащи')}<span className="ml-2 rounded-[6px] bg-white/8 px-1.5 py-[2px] text-[11px] font-medium text-[var(--text-dim)]">
                        {capes.length}
                      </span>
                    </h3>
                    {profiling === current.id && (
                      <RefreshCw className="size-4 animate-spin text-[var(--text-dim)]" />
                    )}
                  </div>

                  {capes.length === 0 ? (
                    <p className="mt-3 text-[12.5px] text-[var(--text-mute)]">
                      {profiling === current.id
                        ? T('Загружаем профиль Minecraft…')
                        : !current.profileMetadata
                          ? T('Профиль ещё не загружен. Нажмите «Обновить профиль».')
                          : T('У этого аккаунта нет доступных плащей.')}
                    </p>
                  ) : (
                    <div className="mt-2.5 grid grid-cols-4 gap-1.5 sm:grid-cols-5">

                      <button
                        type="button"
                        disabled={busy}
                        onMouseEnter={() => sfx.hover()}
                        onClick={() => {
                          sfx.click()
                          void doSetCape(current.id, null)
                        }}
                        className={clsx(
                          'rounded-[10px] p-1.5 text-center transition-colors disabled:opacity-60',
                          !activeCape
                            ? 'bg-[rgba(var(--accent-rgb),0.12)] shadow-[inset_0_0_0_1px_var(--accent)]'
                            : 'bg-white/5 hover:bg-white/8'
                        )}
                      >
                        <div className="grid h-12 place-items-center">
                          {capeBusy === 'none' ? (
                            <RefreshCw className="size-5 animate-spin text-[var(--accent-2)]" />
                          ) : (
                            <ShieldOff className="size-5 text-[var(--text-dim)]" />
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-1 text-left">
                          <span className="truncate text-[10.5px] text-[var(--text-dim)]">{T('Без плаща')}</span>
                          {!activeCape && capeBusy !== 'none' && (
                            <Check className="size-4 shrink-0 text-[var(--accent-2)]" />
                          )}
                        </div>
                      </button>

                      {capes.map((cape) => {
                        const on = activeCape?.id === cape.id
                        return (
                          <button
                            key={cape.id}
                            type="button"
                            disabled={busy}
                            onMouseEnter={() => sfx.hover()}
                            onClick={() => {
                              sfx.click()
                              void doSetCape(current.id, cape.id)
                            }}
                            className={clsx(
                              'rounded-[10px] p-1.5 text-left transition-colors disabled:opacity-60',
                              on
                                ? 'bg-[rgba(var(--accent-rgb),0.12)] shadow-[inset_0_0_0_1px_var(--accent)]'
                                : 'bg-white/5 hover:bg-white/8'
                            )}
                          >
                            <div className="relative grid h-12 place-items-center overflow-hidden">
                              {capeThumbs[cape.id] ? (
                                <img
                                  src={capeThumbs[cape.id]}
                                  alt=""
                                  draggable={false}
                                  className="h-12 w-auto [image-rendering:pixelated]"
                                />
                              ) : (
                                <img
                                  src={cape.url}
                                  alt=""
                                  draggable={false}
                                  className="h-12 w-auto opacity-80 [image-rendering:pixelated]"
                                />
                              )}
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-1">
                              <span className="truncate text-[10.5px] text-[var(--text-dim)]">
                                {cape.alias ?? T('Плащ')}
                              </span>
                              {capeBusy === cape.id ? (
                                <RefreshCw className="size-4 shrink-0 animate-spin text-[var(--accent-2)]" />
                              ) : (
                                on && <Check className="size-4 shrink-0 text-[var(--accent-2)]" />
                              )}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}

                </section>
              )}
              </div>
            </div>
          </div>
        </>
      )}

      <AddAccountModal
        open={adding !== null}
        onClose={() => setAdding(null)}
        initialView={adding === 'local' ? 'local' : 'microsoft'}
      />

      <Modal
        open={Boolean(victim)}
        onClose={() => setRemoving(null)}
        title={T('Удалить аккаунт?')}
        description={T('{v} будет удалён из лаунчера вместе с токенами. Файлы игры и установленные версии останутся на месте.', { v: victim?.username ?? '' })}
        width={420}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>{T('Отмена')}</Button>
            <HoldButton
              holdTime={1800}
              doneLabel={T('Удалено')}
              icon={<Trash2 className="size-4" />}
              onHold={() => {
                if (victim) void remove(victim.id)
                setRemoving(null)
                toast({ tone: 'info', title: T('Аккаунт удалён') })
              }}
            >{T('Удерживайте для удаления')}</HoldButton>
          </>
        }
      >
        <div />
      </Modal>
    </div>
  )
}
