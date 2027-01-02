import { IconPicker } from './IconPicker'
import { useEffect, useState } from 'react'
import {
  Box,
  Check,
  ChevronDown,
  Flame,
  Grid2x2,
  Hammer,
  Layers,
  Package,
  Save
} from 'lucide-react'
import clsx from 'clsx'
import type { LucideIcon } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Popover } from '@/components/ui/Popover'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Controls'
import { VersionPicker } from '@/components/features/VersionPicker'
import { gameApi } from '@/lib/api'
import { useSettings } from '@/store/settings'
import { sfx } from '@/lib/sound'
import type { Instance, LoaderType, McVersion } from '@/types'

import { T } from '@/lib/t'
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
  { id: 'FabricOptiFine', label: 'Fabric + OptiFine', icon: Layers }
]

export function EditBuildModal({
  open,
  instance,
  onClose,
  onSave
}: {
  open: boolean
  instance: Instance | null
  onClose: () => void
  onSave: (patch: {
    name: string
    versionId: string
    loader: LoaderType
    loaderVersion: string
    iconUrl?: string | null
    iconBg?: string | null
    iconSymbol?: string | null
  }) => void
}): JSX.Element {
  const gameDir = useSettings((s) => s.gameDir)

  const [name, setName] = useState('')
  const [mcVersion, setMcVersion] = useState('')
  const [loader, setLoader] = useState<LoaderType>('Vanilla')
  const [loaderVersion, setLoaderVersion] = useState('')

  const [iconUrl, setIconUrl] = useState<string | null>(null)
  const [iconBg, setIconBg] = useState<string | null>(null)
  const [iconSymbol, setIconSymbol] = useState<string | null>(null)

  const [versions, setVersions] = useState<McVersion[]>([])
  const [versionsError, setVersionsError] = useState<string | null>(null)
  const [loadingVersions, setLoadingVersions] = useState(false)

  const [loaderVersions, setLoaderVersions] = useState<
    { version: string; stable: boolean }[]
  >([])
  const [loadingLoader, setLoadingLoader] = useState(false)
  const [loaderError, setLoaderError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !instance) return
    setName(instance.name)
    setMcVersion(instance.versionId)
    setLoader(instance.loader)
    setLoaderVersion(instance.loaderVersion ?? '')
    setIconUrl(instance.iconUrl ?? null)
    setIconBg(instance.iconBg ?? null)
    setIconSymbol(instance.iconSymbol ?? null)
  }, [open, instance])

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
      })
      .catch((err: unknown) => {
        if (!alive) return
        setVersions([])
        setVersionsError(
          err instanceof Error
            ? T('Не удалось получить версии: {message}', { message: err.message })
            : T('Манифест Mojang не ответил')
        )
      })
      .finally(() => {
        if (alive) setLoadingVersions(false)
      })
    return () => {
      alive = false
    }
  }, [open, gameDir])


  useEffect(() => {
    if (!open || loader === 'Vanilla' || !mcVersion) {
      setLoaderVersions([])
      setLoaderError(null)
      return
    }
    let alive = true
    setLoadingLoader(true)
    setLoaderError(null)
    void gameApi
      .loaderVersions(loader, mcVersion)
      .then((data) => {
        if (!alive) return
        setLoaderVersions(data.versions)
        setLoaderError(data.ok ? null : (data.message ?? T('Источник не ответил')))


        const keep = instance?.loaderVersion
        const saved = keep ? data.versions.find((v) => v.version === keep) : undefined
        const first = data.versions.find((v) => v.stable) ?? data.versions[0]
        setLoaderVersion(saved?.version ?? first?.version ?? '')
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
  }, [open, loader, mcVersion, instance?.loaderVersion])

  const submit = (): void => {
    if (!instance) return
    const title = name.trim()
    if (!title || !mcVersion) return
    onSave({
      name: title,
      versionId: mcVersion,
      loader,
      loaderVersion: loader === 'Vanilla' ? '' : loaderVersion,
      iconUrl: iconUrl ?? null,
      iconBg: iconBg ?? null,
      iconSymbol: iconSymbol ?? null
    })
    onClose()
  }

  const canSave =
    Boolean(instance) &&
    name.trim().length > 0 &&
    mcVersion.length > 0 &&
    (loader === 'Vanilla' || loaderVersion.length > 0)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={T('Редактировать сборку')}
      width={640}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{T('Отмена')}</Button>
          <Button
            variant="primary"
            icon={<Save className="size-4" />}
            disabled={!canSave}
            onClick={submit}
          >{T('Сохранить')}</Button>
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
            placeholder={T('Название сборки')}
            autoFocus
          />
        </label>

        <div className="mt-5">
          <div className="mb-1.5 text-[13px] font-medium text-[var(--text)]">{T('Версия Minecraft')}{' '}<span className="text-[var(--danger)]">*</span>
          </div>
          <VersionPicker
            versions={versions.slice(0, 60)}
            selected={mcVersion}
            onSelect={setMcVersion}
            loading={loadingVersions}
          />
          {versionsError && (
            <div className="mt-1.5 text-[11.5px] text-[var(--warn)]">{versionsError}</div>
          )}
        </div>

        <div className="mt-5">
          <div className="mb-2.5 text-[13px] font-medium text-[var(--text)]">Иконка сборки</div>
          <IconPicker bg={iconBg} symbol={iconSymbol} url={iconUrl} change={(bg, symbol, url) => {
            setIconBg(bg)
            setIconSymbol(symbol)
            setIconUrl(url)
          }} />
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

              {loaderError && (
                <div className="mt-1.5 text-[11.5px] text-[var(--warn)]">{T('Версии загрузчика не пришли: {loaderError}', { loaderError })}</div>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 rounded-[12px] border border-[var(--stroke)] bg-white/3 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[var(--text-dim)]">{T('Моды, конфиги и миры останутся на месте. После смены версии или загрузчика сборку нужно будет установить заново.')}</div>
      </div>
    </Modal>
  )
}
