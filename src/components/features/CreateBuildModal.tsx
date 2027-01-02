import { type IconValue } from '@shared/instance-icon'
import { IconPicker } from './IconPicker'
import { useEffect, useMemo, useState } from 'react'
import {
  Box,
  Check,
  ChevronDown,
  Flame,
  Grid2x2,
  Hammer,
  Layers,
  Package,
  Plus,
  RefreshCw
} from 'lucide-react'
import clsx from 'clsx'
import type { LucideIcon } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Popover } from '@/components/ui/Popover'
import { Button } from '@/components/ui/Button'
import { Input, Segmented } from '@/components/ui/Controls'
import { VersionPicker } from '@/components/features/VersionPicker'
import { gameApi } from '@/lib/api'
import { useSettings } from '@/store/settings'
import { sfx } from '@/lib/sound'
import type { LoaderType, McVersion } from '@/types'

import { T, locale } from '@/lib/t'
interface LoaderOption {
  id: LoaderType
  label: string
  icon: LucideIcon

  unavailable?: boolean

  note?: string
}

const LOADERS: LoaderOption[] = [
  { id: 'Vanilla', label: 'Vanilla', icon: Box },
  { id: 'Fabric', label: 'Fabric', icon: Layers },
  { id: 'Quilt', label: 'Quilt', icon: Grid2x2 },
  { id: 'Forge', label: 'Forge', icon: Hammer },
  { id: 'NeoForge', label: 'NeoForge', icon: Flame },
  { id: 'ForgeOptiFine', label: 'Forge + OptiFine', icon: Hammer },
  { id: 'FabricOptiFine', label: 'Fabric + OptiFine', icon: Layers },
  { id: 'Forge', label: 'OptiFine', icon: Package, unavailable: true, note: T('Скоро') }
]

type VersionScope = 'stable' | 'all'

export function CreateBuildModal({
  open,
  onClose,
  onCreate
}: {
  open: boolean
  onClose: () => void
  onCreate: (data: {
    name: string
    mcVersion: string
    loader: LoaderType
    loaderVersion: string
    modpack: boolean
    icon?: IconValue
  }) => void
}): JSX.Element {
  const gameDir = useSettings((s) => s.gameDir)
  const defaultLoader = useSettings((s) => s.defaultLoader)

  const initialLoader = (): LoaderType =>
    (['Fabric', 'Forge', 'NeoForge', 'Quilt', 'ForgeOptiFine', 'FabricOptiFine', 'Vanilla'] as string[]).includes(defaultLoader)
      ? (defaultLoader as LoaderType)
      : 'Vanilla'

  const [icon, setIcon] = useState<IconValue>({})
  const [name, setName] = useState('')
  const [modpack, setModpack] = useState(false)
  const [scope, setScope] = useState<VersionScope>('stable')
  const [mcVersion, setMcVersion] = useState('')
  const [loader, setLoader] = useState<LoaderType>(initialLoader())
  const [loaderVersion, setLoaderVersion] = useState('')

  const [versions, setVersions] = useState<McVersion[]>([])
  const [versionsError, setVersionsError] = useState<string | null>(null)
  const [versionsAt, setVersionsAt] = useState<number | null>(null)
  const [loadingVersions, setLoadingVersions] = useState(false)

  const [loaderVersions, setLoaderVersions] = useState<
    { version: string; stable: boolean }[]
  >([])
  const [loaderVersionsAt, setLoaderVersionsAt] = useState<number | null>(null)
  const [loadingLoader, setLoadingLoader] = useState(false)
  const [loaderError, setLoaderError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let alive = true
    setLoadingVersions(true)
    setVersionsError(null)
    void gameApi
      .manifest(gameDir)
      .then((data) => {
        if (!alive) return
        setVersions(data.versions)
        setVersionsAt(Date.now())
        setMcVersion((current) => current || data.latest.release)
      })
      .catch((err: unknown) => {
        if (!alive) return
        setVersions([])
        setVersionsError(
          err instanceof Error ? T('Не удалось получить версии: {message}', { message: err.message }) : T('Манифест Mojang не ответил')
        )
      })
      .finally(() => {
        if (alive) setLoadingVersions(false)
      })
    return () => {
      alive = false
    }
  }, [open, gameDir])

  const visibleVersions = useMemo(() => {
    const list = scope === 'stable' ? versions.filter((v) => v.type === 'release') : versions
    return list.slice(0, 60)
  }, [versions, scope])


  useEffect(() => {
    if (!open || loader === 'Vanilla' || !mcVersion) {
      setLoaderVersions([])
      setLoaderVersionsAt(null)
      setLoaderError(null)
      return
    }
    let alive = true
    setLoadingLoader(true)
    setLoaderError(null)


    setLoaderVersion('')
    void gameApi
      .loaderVersions(loader, mcVersion)
      .then((data) => {
        if (!alive) return
        setLoaderVersions(data.versions)
        setLoaderVersionsAt(data.updatedAt)
        setLoaderError(data.ok ? null : (data.message ?? T('Источник не ответил')))

        const first = data.versions.find((v) => v.stable) ?? data.versions[0]
        setLoaderVersion(first?.version ?? '')
      })
      .catch((err: unknown) => {
        if (!alive) return
        setLoaderVersions([])
        setLoaderError(err instanceof Error ? err.message : T('Источник не ответил'))
      })
      .finally(() => {
        if (alive) setLoadingLoader(false)
      })
    return () => {
      alive = false
    }
  }, [open, loader, mcVersion])

  const reset = (): void => {
    setName('')
    setIcon({})
    setModpack(false)
    setScope('stable')
    setLoader(initialLoader())
    setLoaderVersion('')
    setLoaderError(null)
  }

  const cancel = (): void => {
    reset()
    onClose()
  }

  const submit = (): void => {
    if (modpack) {
      onCreate({ name: '', mcVersion: '', loader, loaderVersion: '', modpack: true })
      reset()
      onClose()
      return
    }
    const title = name.trim()
    if (!title) return
    onCreate({
      name: title,
      mcVersion,
      loader,
      loaderVersion: loader === 'Vanilla' ? '' : loaderVersion,
      icon,
      modpack
    })
    reset()
    onClose()
  }


  const canCreate =
    name.trim().length > 0 &&
    mcVersion.length > 0 &&
    (loader === 'Vanilla' || loaderVersion.length > 0)

  const updatedCaption = (at: number | null): string => {
    if (!at) return T('Список версий обновлен: -')
    const d = new Date(at)
    return T('Список версий обновлен: {v} г., {v2}.', { v: d.toLocaleDateString(locale()), v2: d.toLocaleTimeString(
      locale(),
      { hour: '2-digit', minute: '2-digit' }
    ) })
  }

  return (
    <Modal
      open={open}
      onClose={cancel}
      title={T('Создать сборку')}
      width={640}
      footer={
        <>
          <Button variant="ghost" onClick={cancel}>{T('Отмена')}</Button>
          <Button
            variant="primary"
            icon={<Plus className="size-4" />}
            disabled={!modpack && !canCreate}
            onClick={submit}
          >{modpack ? T('Установить модпак') : T('Создать сборку')}</Button>
        </>
      }
    >
      <div className="max-h-[62vh] overflow-y-auto px-6 pb-6">

        <label className="block">
          <div className="mb-1.5 text-[13px] font-medium text-[var(--text)]">{T('Название')}{' '}<span className="text-[var(--danger)]">*</span>
          </div>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={T('Выживание Vanilla')}
            autoFocus
          />
        </label>

        {!modpack && <div className="mt-4"><IconPicker value={icon} onChange={setIcon} /></div>}

        <button
          type="button"
          onMouseEnter={() => sfx.hover()}
          onClick={() => {
            sfx.toggle(!modpack)
            setModpack((v) => !v)
          }}
          className={clsx(
            'mt-4 flex w-full items-start gap-3 rounded-[12px] border p-3.5 text-left transition-colors',
            modpack
              ? 'border-[rgba(var(--accent-rgb),0.45)] bg-[rgba(var(--accent-rgb),0.10)]'
              : 'border-[var(--stroke)] bg-white/3 hover:bg-white/5'
          )}
        >
          <span
            className={clsx(
              'mt-0.5 grid size-8 shrink-0 place-items-center rounded-[10px] transition-colors',
              modpack
                ? 'bg-[rgba(var(--accent-rgb),0.2)] text-[var(--accent-2)]'
                : 'bg-white/6 text-[var(--text-dim)]'
            )}
          >
            <Package className="size-4" />
          </span>
          <span className="min-w-0">
            <span
              className={clsx(
                'block text-[13.5px] font-medium',
                modpack ? 'text-[var(--text)]' : 'text-[var(--text)]'
              )}
            >{T('Установить модпак вместо этого')}</span>
            <span className="mt-0.5 block text-[12px] leading-relaxed text-[var(--text-mute)]">{T('Выбрать готовую сборку в каталоге Modrinth.')}</span>
          </span>
        </button>


        <div className="mt-5 border-t border-[var(--stroke)] pt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="text-[13px] font-medium text-[var(--text)]">{T('Версия игры')}</div>
            <Button
              variant="ghost"
              size="sm"
              icon={<RefreshCw className={loadingVersions ? 'size-3.5 animate-spin' : 'size-3.5'} />}
              onClick={() => {
                setLoadingVersions(true)
                setVersionsError(null)
                void gameApi
                  .manifest(gameDir)
                  .then((data) => {
                    setVersions(data.versions)
                    setVersionsAt(Date.now())
                    setMcVersion((current) => current || data.latest.release)
                  })
                  .catch((err: unknown) => {
                    setVersionsError(
                      err instanceof Error
                        ? T('Не удалось получить версии: {message}', { message: err.message })
                        : T('Манифест Mojang не ответил')
                    )
                  })
                  .finally(() => setLoadingVersions(false))
              }}
            >{T('Обновить версии')}</Button>
          </div>

          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { value: 'stable', label: T('Стабильные версии') },
              { value: 'all', label: T('Все версии') }
            ]}
          />
        </div>


        <div className="mt-5">
          <div className="mb-1.5 text-[13px] font-medium text-[var(--text)]">{T('Версия Minecraft')}{' '}<span className="text-[var(--danger)]">*</span>
          </div>

          <VersionPicker
            versions={visibleVersions}
            selected={mcVersion}
            onSelect={setMcVersion}
            loading={loadingVersions}
          />

          <div className="mt-1.5 text-[11.5px] text-[var(--text-mute)]">{updatedCaption(versionsAt)}</div>
          {versionsError && (
            <div className="mt-1 text-[11.5px] text-[var(--warn)]">{versionsError}</div>
          )}
        </div>


        <div className="mt-5 border-t border-[var(--stroke)] pt-5">
          <div className="mb-2.5 text-[13px] font-medium text-[var(--text)]">{T('Загрузчик')}</div>

          <div className="grid grid-cols-3 gap-2">
            {LOADERS.map((option) => {
              const Icon = option.icon
              const active = !option.unavailable && loader === option.id
              return (
                <button
                  key={option.label}
                  type="button"
                  disabled={option.unavailable}
                  onMouseEnter={() => sfx.hover()}
                  onClick={() => {
                    sfx.click()
                    setLoader(option.id)
                  }}
                  className={clsx(
                    'flex flex-col items-start gap-1 rounded-[12px] border p-2.5 text-left transition-colors',
                    option.unavailable && 'cursor-not-allowed opacity-55',
                    active
                      ? 'border-[rgba(var(--accent-rgb),0.5)] bg-[rgba(var(--accent-rgb),0.12)]'
                      : 'border-[var(--stroke)] bg-white/3 hover:bg-white/6'
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon
                      className={clsx(
                        'size-4',
                        active ? 'text-[var(--accent-2)]' : 'text-[var(--text-dim)]'
                      )}
                    />
                    <span
                      className={clsx(
                        'text-[12.5px] font-medium',
                        active ? 'text-[var(--text)]' : 'text-[var(--text-dim)]'
                      )}
                    >
                      {option.label}
                    </span>
                  </span>
                  {option.unavailable && (
                    <span className="text-[10.5px] font-medium text-[var(--warn)]">
                      {option.note ?? T('Не выпущен')}
                    </span>
                  )}
                </button>
              )
            })}
          </div>


          {loader !== 'Vanilla' && (
            <div className="mt-3.5">
              <div className="mb-1.5 text-[13px] font-medium text-[var(--text)]">{T('Версия {loader}', { loader })}</div>
              <Popover
                width={320}
                side="down"
                align="left"
                trigger={({ toggle }) => (
                  <button
                    type="button"
                    disabled={loadingLoader || loaderVersions.length === 0}
                    onMouseEnter={() => sfx.hover()}
                    onClick={() => {
                      sfx.click()
                      toggle()
                    }}
                    className="flex h-11 w-full items-center gap-2.5 rounded-[12px] bg-white/5 px-3.5 text-left text-[13.5px] text-[var(--text)] transition-colors hover:bg-white/8 focus:shadow-[0_0_0_1px_rgba(var(--accent-rgb),0.5)] disabled:opacity-50"
                  >
                    <Package className="size-4 shrink-0 text-[var(--text-mute)]" />
                    <span className="grow truncate">
                      {loadingLoader
                        ? T('Загрузка…')
                        : loaderVersion || (loaderVersions.length ? T('Выбери версию') : '-')}
                    </span>
                    <ChevronDown className="size-4 shrink-0 text-[var(--text-mute)]" />
                  </button>
                )}
              >
                {(close) => (
                  <div className="max-h-[240px] overflow-y-auto p-0.5">
                    {loaderVersions.map((v) => (
                      <button
                        key={v.version}
                        type="button"
                        onMouseEnter={() => sfx.hover()}
                        onClick={() => {
                          sfx.click()
                          setLoaderVersion(v.version)
                          close()
                        }}
                        className={clsx(
                          'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13px] transition-colors',
                          v.version === loaderVersion
                            ? 'bg-white/10 font-medium text-[var(--text)]'
                            : 'text-[var(--text-dim)] hover:bg-white/6'
                        )}
                      >
                        <span className="grow truncate">{v.version}</span>
                        {v.version === loaderVersion && (
                          <Check className="size-3.5 shrink-0 text-[var(--accent-2)]" />
                        )}
                      </button>
                    ))}
                    {loaderVersions.length === 0 && (
                      <div className="px-2.5 py-4 text-center text-[12px] text-[var(--text-mute)]">
                        {loaderError
                          ? T('Не удалось получить список версий - проверь связь')
                          : T('Для этой версии Minecraft загрузчик не выпущен')}
                      </div>
                    )}
                  </div>
                )}
              </Popover>

              {loaderError ? (
                <div className="mt-1.5 text-[11.5px] text-[var(--warn)]">{T('Версии загрузчика не пришли: {loaderError}', { loaderError })}</div>
              ) : (
                <div className="mt-1.5 text-[11.5px] text-[var(--text-mute)]">
                  {updatedCaption(loaderVersionsAt)}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
