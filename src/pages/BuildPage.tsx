import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  Download,
  FileArchive,
  FolderOpen,
  Hammer,
  Image,
  Info,
  Package,
  Pencil,
  Play,
  RefreshCw,
  Terminal,
  Trash2,
  Wrench,
  Box
} from 'lucide-react'
import clsx from 'clsx'
import { Button, IconButton } from '@/components/ui/Button'
import { Toggle } from '@/components/ui/Controls'
import { EmptyState } from '@/components/common/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { ImageZoom } from '@/components/common/ImageZoom'
import { useInstances, useActiveInstance } from '@/store/instances'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import { useInstaller } from '@/store/installer'
import { formatBytes, gameApi } from '@/lib/api'
import { formatRelative, pluralize } from '@/lib/format'
import { sfx } from '@/lib/sound'
import type { BuildFile, BuildFileKind, BuildStatsView } from '@/types'

import { T } from '@/lib/t'
type Tab = 'overview' | 'mods' | 'resourcepacks' | 'shaderpacks' | 'saves' | 'screenshots' | 'logs' | 'launch'

const TABS: { key: Tab; label: string; icon: JSX.Element }[] = [
  { key: 'overview', label: T('Обзор'), icon: <Info className="size-4" /> },
  { key: 'mods', label: T('Моды'), icon: <Package className="size-4" /> },
  { key: 'resourcepacks', label: T('Ресурспаки'), icon: <FileArchive className="size-4" /> },
  { key: 'shaderpacks', label: T('Шейдеры'), icon: <Wrench className="size-4" /> },
  { key: 'saves', label: T('Миры'), icon: <Box className="size-4" /> },
  { key: 'screenshots', label: T('Скриншоты'), icon: <Image className="size-4" /> },
  { key: 'logs', label: T('Лог'), icon: <Terminal className="size-4" /> },
  { key: 'launch', label: T('Настройки запуска'), icon: <Play className="size-4" /> }
]

const FILE_TABS: Tab[] = ['mods', 'resourcepacks', 'shaderpacks', 'saves', 'screenshots']

const EMPTY_TITLES: Record<string, string> = {
  mods: T('Модов пока нет'),
  resourcepacks: T('Ресурспаков пока нет'),
  shaderpacks: T('Шейдеров пока нет'),
  saves: T('Миров пока нет'),
  screenshots: T('Скриншотов пока нет')
}

export function BuildPage(): JSX.Element {
  const buildId = useUi((s) => s.buildId)
  const go = useUi((s) => s.go)
  const toast = useUi((s) => s.toast)
  const logs = useUi((s) => s.logs)

  const instances = useInstances((s) => s.instances)
  const refresh = useInstances((s) => s.refresh)
  const update = useInstances((s) => s.update)
  const active = useActiveInstance()

  const gameDir = useSettings((s) => s.gameDir)
  const setSetting = useSettings((s) => s.set)

  const installProgress = useInstaller((s) => s.progress)
  const installerActive = useInstaller((s) => s.active)

  const [tab, setTab] = useState<Tab>('overview')
  const [stats, setStats] = useState<BuildStatsView | null>(null)
  const [loading, setLoading] = useState(true)
  const [files, setFiles] = useState<BuildFile[]>([])
  const [filesLoading, setFilesLoading] = useState(false)
  const [busy, setBusy] = useState<'install' | 'repair' | 'rename' | null>(null)

  const [fileToDelete, setFileToDelete] = useState<{
    name: string
    kind: BuildFileKind
    isDirectory: boolean
  } | null>(null)
  const [deletingFile, setDeletingFile] = useState(false)
  const [togglingMod, setTogglingMod] = useState<string | null>(null)

  const instance = useMemo(
    () => instances.find((i) => i.id === buildId) ?? null,
    [instances, buildId]
  )

  const installedHere = Boolean(
    instance &&
      installProgress &&
      installerActive &&
      installProgress.versionId === instance.versionId
  )

  const loadStats = useCallback(async () => {
    if (!instance) return
    setLoading(true)
    const view = await gameApi.instanceStats(gameDir, instance.id)
    setStats(view)
    setLoading(false)
  }, [gameDir, instance])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  useEffect(() => {
    let alive = true
    if (!instance || !FILE_TABS.includes(tab)) {
      setFiles([])
      return
    }
    setFilesLoading(true)
    void gameApi
      .instanceFiles(gameDir, instance.id, tab as BuildFileKind)
      .then((list) => {
        if (alive) setFiles(list)
        if (alive) setFilesLoading(false)
      })
    return () => {
      alive = false
    }
  }, [gameDir, instance, tab])

  useEffect(() => {
    if (!instance || !FILE_TABS.includes(tab)) {
      useUi.getState().setDropTarget(null)
      return
    }
    useUi.getState().setDropTarget({ instanceId: instance.id, kind: tab as BuildFileKind })
    return () => useUi.getState().setDropTarget(null)
  }, [instance?.id, tab])

  const install = async (): Promise<void> => {
    if (!instance) return
    setBusy('install')
    const result = await gameApi.install(gameDir, instance.versionId, instance.id)
    setBusy(null)
    if (result.ok) {
      await Promise.all([refresh(), loadStats()])
      toast({ tone: 'success', title: T('Minecraft {versionId} скачан', { versionId: instance.versionId }) })
    } else {
      toast({ tone: 'error', title: T('Не удалось скачать версию'), description: result.message })
    }
  }


  const repair = async (): Promise<void> => {
    if (!instance) return
    setBusy('repair')
    const result = await gameApi.repairInstance(gameDir, instance.id)
    setBusy(null)
    if (result.ok) {
      await Promise.all([refresh(), loadStats()])
      toast({ tone: 'success', title: T('Сборка починена') })
    } else {
      toast({ tone: 'error', title: T('Не удалось починить сборку'), description: result.message })
    }
  }


  const openFolder = async (key?: string): Promise<void> => {
    if (!instance) return
    const result = await gameApi.openInstanceFolder(gameDir, instance.id, key)
    if (!result.ok) {
      toast({ tone: 'error', title: T('Не удалось открыть папку'), description: result.message })
    }
  }


  const removeFile = async (): Promise<void> => {
    if (!instance || !fileToDelete || deletingFile) return
    const target = fileToDelete
    setDeletingFile(true)
    const result = await gameApi.deleteInstanceFile(
      gameDir,
      instance.id,
      target.kind,
      target.name
    )
    setDeletingFile(false)
    if (!result.ok) {
      sfx.error()
      toast({ tone: 'error', title: T('Не удалось удалить файл'), description: result.message })
      return
    }
    sfx.success()
    setFileToDelete(null)
    toast({ tone: 'success', title: T('Файл удалён'), description: target.name })
    setFiles((prev) => prev.filter((f) => f.name !== target.name))
    await Promise.all([loadStats(), refresh()])
  }

  const toggleMod = async (file: BuildFile, enabled: boolean): Promise<void> => {
    if (!instance || togglingMod) return
    setTogglingMod(file.name)
    try {
      const result = await gameApi.setModEnabled(gameDir, instance.id, file.name, enabled)
      if (!result.ok) {
        toast({ tone: 'error', title: T('Не удалось изменить состояние мода'), description: result.message })
        return
      }
      setFiles(await gameApi.instanceFiles(gameDir, instance.id, 'mods'))
      await Promise.all([loadStats(), refresh()])
    } finally {
      setTogglingMod(null)
    }
  }

  const rename = async (): Promise<void> => {
    if (!instance) return
    const next = window.prompt(T('Новое название сборки'), instance.name)
    if (next === null) return
    const title = next.trim()
    if (!title || title === instance.name) return
    setBusy('rename')
    const changed = await update(instance.id, { name: title })
    setBusy(null)
    if (changed) toast({ tone: 'success', title: T('Сборка переименована: «{title}»', { title }) })
  }


  const play = (): void => {
    if (!instance) return
    setSetting('activeInstance', instance.id)
    setSetting('defaultVersion', instance.versionId)
    useUi.getState().requestLaunch()
    go('play')
  }



  if (!instance) {
    return (
      <div className="h-full overflow-y-auto p-5">
        <BackButton onClick={() => go('builds')} />
        <div className="mt-4">
          <EmptyState
            icon={<Package className="size-6" />}
            title={T('Сборка не найдена')}
            description={T('Эта сборка могла быть удалена или перемещена.')}
            action={
              <Button variant="primary" size="sm" onClick={() => go('builds')}>{T('Назад к сборкам')}</Button>
            }
          />
        </div>
      </div>
    )
  }

  const isActive = active?.id === instance.id
  const s = stats?.stats
  const meta = stats?.meta

  return (
    <div className="h-full overflow-y-auto p-5">

      <motion.header
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="mb-4 flex flex-wrap items-center gap-3"
      >
        <BackButton onClick={() => go('builds')} />


        {instance.iconUrl && (
          <div className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-white/6">
            <ImageZoom
              src={instance.iconUrl}
              className="grid size-full place-items-center"
            >
              <img
                src={instance.iconUrl}
                alt=""
                className="relative size-[76%] rounded-[6px] object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none'
                }}
              />
            </ImageZoom>
          </div>
        )}

        <div className="min-w-0 grow">
          <div className="flex items-center gap-2">
            <h1 className="h1 truncate">{instance.name}</h1>
            {instance.installed && (
              <span className="shrink-0 rounded-[6px] border border-[rgba(var(--success-rgb),0.45)] px-1.5 py-px text-[10.5px] font-medium text-[var(--success)]">{T('Установлена')}</span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[var(--text-dim)]">
            <span className="font-medium text-[var(--text)]">{instance.versionId || '-'}</span>
            <span className="text-[var(--text-mute)]">/</span>
            <span>
              {instance.loader}
              {instance.loaderVersion ? ` ${instance.loaderVersion}` : ''}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="soft"
            size="sm"
            icon={<Pencil className="size-4" />}
            onClick={() => {
              void rename()
            }}
            disabled={busy === 'rename'}
          >{T('Редактировать сборку')}</Button>
          <Button
            variant={isActive ? 'soft' : 'outline'}
            size="sm"
            onClick={() => {
              setSetting('activeInstance', instance.id)
              setSetting('defaultVersion', instance.versionId)
              toast({ tone: 'success', title: T('Сборка «{name}» выбрана', { name: instance.name }) })
            }}
            disabled={isActive}
          >
            {isActive ? T('Выбрана') : T('Выбрать')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Play className="size-3.5 fill-current" />}
            onClick={play}
          >{T('Играть')}</Button>
        </div>
      </motion.header>


      <div
        data-no-global-motion
        role="tablist"
        aria-label={T('Разделы сборки')}
        className="mb-4 flex items-center gap-1 overflow-x-auto rounded-[14px] bg-white/[0.035] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {TABS.map((item) => {
          const active = tab === item.key
          return (
            <motion.button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              whileHover={active ? undefined : { y: -1 }}
              whileTap={{ scale: 0.975 }}
              onMouseEnter={() => sfx.hover()}
              onClick={() => {
                if (active) return
                sfx.click()
                setTab(item.key)
              }}
              className={clsx(
                'relative isolate flex shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 py-2.5 text-[12.5px] font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60',
                active ? 'text-[var(--text)]' : 'text-[var(--text-dim)] hover:text-[var(--text)]'
              )}
            >
              {active && (
                <motion.span
                  layoutId="build-tab-pill"
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-[10px] bg-white/10 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
                  transition={{ type: 'spring', stiffness: 560, damping: 38, mass: 0.72 }}
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">{item.icon}{item.label}</span>
            </motion.button>
          )
        })}
      </div>


      {tab === 'overview' && (
        <Overview
          instance={instance}
          stats={s ?? null}
          meta={meta ?? null}
          javaRequired={stats?.javaRequired ?? null}
          javaVersion={stats?.javaVersion ?? null}
          javaInstalled={Boolean(stats?.javaInstalled)}
          loading={loading}
          installing={installedHere}
          busy={busy}
          installPercent={installProgress ? Math.round(installProgress.progress * 100) : 0}
          onInstall={() => {
            void install()
          }}
          onRepair={() => {
            void repair()
          }}
          onOpenMods={() => {
            void openFolder('mods')
          }}
          onOpenConfig={() => {
            void openFolder('config')
          }}
          onOpenFolder={() => {
            void openFolder('root')
          }}
        />
      )}


      {FILE_TABS.includes(tab) && (
        <FileTab
          kind={tab}
          files={files}
          loading={filesLoading}
          togglingMod={togglingMod}
          onToggle={(file, enabled) => void toggleMod(file, enabled)}
          onOpen={() => {
            void openFolder(tab)
          }}
          onDelete={(file) => {
            sfx.click()
            setFileToDelete({ name: file.name, kind: tab as BuildFileKind, isDirectory: file.isDirectory })
          }}
        />
      )}


      {tab === 'logs' && <LogTab logs={logs} />}


      {tab === 'launch' && (
        <LaunchSettings
          instanceId={instance.id}
          memory={meta?.memory ?? instance.memory}
          width={meta?.width ?? instance.width}
          height={meta?.height ?? instance.height}
          fullscreen={meta?.fullscreen ?? instance.fullscreen}
          onSave={async (patch) => {
            const changed = await update(instance.id, patch)
            if (changed) {
              await loadStats()
              toast({ tone: 'success', title: T('Настройки запуска сохранены') })
            } else {
              toast({ tone: 'error', title: T('Не удалось сохранить настройки') })
            }
          }}
        />
      )}


      <Modal
        open={fileToDelete !== null}
        onClose={() => setFileToDelete(null)}
        title={T('Удалить файл?')}
        description={
          fileToDelete?.isDirectory
            ? T('Мир «{name}» будет удалён вместе со всеми сохранениями.', { name: fileToDelete.name })
            : T('Файл «{v}» будет удалён из папки сборки.', { v: fileToDelete?.name ?? '' })
        }
        width={420}
        footer={
          <>
            <Button variant="ghost" onClick={() => setFileToDelete(null)}>{T('Отмена')}</Button>
            <Button variant="danger" loading={deletingFile} onClick={() => void removeFile()}>{T('Удалить')}</Button>
          </>
        }
      />
    </div>
  )
}



function BackButton({ onClick }: { onClick: () => void }): JSX.Element {
  return (
    <IconButton label={T('Назад к сборкам')} className="size-9" onClick={onClick}>
      <ArrowLeft className="size-4.5" />
    </IconButton>
  )
}


function Overview({
  instance,
  stats,
  meta,
  javaRequired,
  javaVersion,
  javaInstalled,
  loading,
  installing,
  busy,
  installPercent,
  onInstall,
  onRepair,
  onOpenMods,
  onOpenConfig,
  onOpenFolder
}: {
  instance: { id: string; dir: string; installed: boolean; mods: number }
  stats: BuildStatsView['stats'] | null
  meta: BuildStatsView['meta'] | null
  javaRequired: number | null
  javaVersion: string | null
  javaInstalled: boolean
  loading: boolean
  installing: boolean
  busy: 'install' | 'repair' | 'rename' | null
  installPercent: number
  onInstall: () => void
  onRepair: () => void
  onOpenMods: () => void
  onOpenConfig: () => void
  onOpenFolder: () => void
}): JSX.Element {
  const counters = [
    { label: T('Моды'), value: stats?.mods ?? 0 },
    { label: T('Ресурспаки'), value: stats?.resourcePacks ?? 0 },
    { label: T('Шейдеры'), value: stats?.shaderPacks ?? 0 },
    { label: T('Миры'), value: stats?.saves ?? 0 },
    { label: T('Скриншоты'), value: stats?.screenshots ?? 0 }
  ]

  const rows: { label: string; value: string }[] = [
    { label: T('Версия Java'), value: javaLabel(javaRequired, javaVersion, javaInstalled) },
    { label: T('Размер сборки'), value: stats ? formatBytes(stats.size) : '-' },
    {
      label: T('Последний запуск'),
      value: meta?.lastLaunch ? formatRelative(new Date(meta.lastLaunch).toISOString()) : T('Ещё не запускалась')
    },
    {
      label: T('Последние изменения'),
      value: stats?.lastModified ? formatRelative(new Date(stats.lastModified).toISOString()) : '-'
    },
    { label: T('Папка сборки'), value: instance.dir }
  ]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.24 }}
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_264px]"
    >

      <div className="space-y-4">
        <div className="panel p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="text-[13.5px] font-medium text-[var(--text)]">{T('Сведения о сборке')}</div>
            <Button
              variant="ghost"
              size="sm"
              icon={<FolderOpen className="size-4" />}
              onClick={onOpenFolder}
            >{T('Открыть папку')}</Button>
          </div>

          <dl className="space-y-2">
            {rows.map((row) => (
              <div key={row.label} className="flex items-baseline gap-3 text-[12.5px]">
                <dt className="w-[170px] shrink-0 text-[var(--text-mute)]">{row.label}</dt>
                <dd className="min-w-0 grow truncate font-medium text-[var(--text)]" title={row.value}>
                  {loading && row.label !== T('Папка сборки') ? (
                    <span className="inline-block h-3.5 w-24 rounded bg-white/8" />
                  ) : (
                    row.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>


        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {counters.map((c) => (
            <div key={c.label} className="panel px-3 py-3">
              <div className="text-[19px] font-medium tabular-nums leading-none text-[var(--text)]">
                {loading ? '-' : c.value}
              </div>
              <div className="mt-1.5 text-[11.5px] text-[var(--text-mute)]">
                {c.label}
              </div>
            </div>
          ))}
        </div>
      </div>


      <div className="space-y-2.5">
        <Button variant="soft" size="sm" full icon={<Package className="size-4" />} onClick={onOpenMods}>{T('Открыть папку с модами')}</Button>
        <Button variant="soft" size="sm" full icon={<FolderOpen className="size-4" />} onClick={onOpenConfig}>{T('Открыть папку с конфигами')}</Button>

        <div className="pt-1">
          <Button
            variant="primary"
            size="sm"
            full
            icon={instance.installed ? <Hammer className="size-4" /> : <Download className="size-4" />}
            loading={
              instance.installed ? busy === 'repair' : busy === 'install' || (installing && busy !== 'repair')
            }
            disabled={installing || busy !== null}
            onClick={instance.installed ? onRepair : onInstall}
          >
            {!instance.installed
              ? installing
                ? T('Установка {installPercent}%', { installPercent })
                : T('Установить')
              : busy === 'repair'
                ? T('Починка {installPercent}%', { installPercent })
                : T('Починить')}
          </Button>
        </div>

        {!instance.installed && (
          <Button
            variant="outline"
            size="sm"
            full
            icon={<Hammer className="size-4" />}
            loading={busy === 'repair'}
            disabled={installing || busy !== null}
            onClick={onRepair}
          >
            {busy === 'repair' ? T('Починка {installPercent}%', { installPercent }) : T('Починить')}
          </Button>
        )}

        <p className="pt-1 text-[11.5px] leading-relaxed text-[var(--text-mute)]">{T('«Установить» загружает файлы версии при первом запуске. «Починить» проверяет уже загруженные файлы и повторно загружает только повреждённые.')}</p>
      </div>
    </motion.div>
  )
}

function javaLabel(required: number | null, version: string | null, installed: boolean): string {
  if (required === null && !installed) return T('Java неизвестна')
  const want = required ? `Java ${required}` : 'Java'
  if (!installed || !version) return T('{want} · не установлена', { want })
  return T('{want} · {version} - установлена', { want, version })
}


function FileTab({
  kind,
  files,
  loading,
  togglingMod,
  onToggle,
  onOpen,
  onDelete
}: {
  kind: Tab
  files: BuildFile[]
  loading: boolean
  togglingMod: string | null
  onToggle: (file: BuildFile, enabled: boolean) => void
  onOpen: () => void
  onDelete: (file: BuildFile) => void
}): JSX.Element {
  return (
    <motion.div
      key={kind}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.24 }}
      className="space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-[var(--text-mute)]">
          {files.length ? pluralize(files.length, [T('файл'), T('файла'), T('файлов')]) : ''}
        </div>
        <Button variant="soft" size="sm" icon={<FolderOpen className="size-4" />} onClick={onOpen}>{T('Открыть папку')}</Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[52px] rounded-[13px] border border-white/6 bg-white/3" />
          ))}
        </div>
      ) : files.length ? (
        <div className="space-y-1.5">
          {files.map((file) => (
            <div
              key={file.name}
              className="flex items-center gap-3 rounded-[12px] border border-[var(--stroke)] bg-white/3 px-3 py-2.5 transition-colors hover:bg-white/5"
            >
              <div className="min-w-0 grow">
                <div className="truncate text-[13px] font-medium text-[var(--text)]">{file.name}</div>
                <div className="mt-0.5 text-[11.5px] text-[var(--text-mute)]">
                  {formatRelative(new Date(file.modified).toISOString())}
                </div>
              </div>
              {kind === 'mods' && !file.isDirectory && /\.jar(?:\.disabled)?$/i.test(file.name) ? (
                <Toggle checked={file.enabled} disabled={Boolean(togglingMod)} label={file.name}
                  onChange={(enabled) => onToggle(file, enabled)} />
              ) : !file.enabled && (
                <span className="shrink-0 rounded-[6px] border border-[var(--stroke-strong)] px-1.5 py-px text-[10.5px] text-[var(--text-mute)]">{T('Выключен')}</span>
              )}
              <span className="shrink-0 text-[12px] tabular-nums text-[var(--text-dim)]">
                {file.isDirectory ? T('папка') : formatBytes(file.size)}
              </span>
              <IconButton
                label={file.isDirectory ? T('Удалить мир') : T('Удалить файл')}
                className="size-8 shrink-0 text-[var(--text-mute)] hover:text-[var(--danger)]"
                onClick={() => onDelete(file)}
              >
                <Trash2 className="size-4" />
              </IconButton>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Package className="size-6" />}
          title={EMPTY_TITLES[kind] ?? T('Папка пуста')}
          description={T('Файлы появятся здесь, как только положишь их в папку сборки.')}
          action={
            <Button variant="soft" size="sm" icon={<FolderOpen className="size-4" />} onClick={onOpen}>{T('Открыть папку')}</Button>
          }
        />
      )}
    </motion.div>
  )
}


function LogTab({ logs }: { logs: { time: string; level: string; text: string }[] }): JSX.Element {
  const endRef = useRef<HTMLDivElement | null>(null)
  const [follow, setFollow] = useState(true)

  useEffect(() => {
    if (follow) endRef.current?.scrollIntoView({ behavior: 'auto' })
  }, [logs, follow])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.24 }}
      className="space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-[var(--text-mute)]">
          {logs.length
            ? T('Строк в логе: {length}', { length: logs.length })
            : T('Лог пуст - запусти сборку, и сюда пойдут строки игры')}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-[12px] text-[var(--text-dim)]">
            <Toggle checked={follow} onChange={setFollow} label={T('Следить за низом')} />{T('Вниз')}</label>
        </div>
      </div>

      <div className="panel max-h-[54vh] overflow-y-auto p-3 font-mono text-[12px] leading-[1.65]">
        {logs.length ? (
          logs.map((line, i) => (
            <div
              key={i}
              className={clsx(
                'whitespace-pre-wrap break-words',
                line.level === 'ERROR'
                  ? 'text-[var(--danger)]'
                  : line.level === 'WARN'
                    ? 'text-[var(--warn)]'
                    : 'text-[var(--text-dim)]'
              )}
            >
              <span className="text-[var(--text-mute)]">[{line.time}]</span> {line.text}
            </div>
          ))
        ) : (
          <div className="text-[var(--text-mute)]">{T('Пока пусто')}</div>
        )}
        <div ref={endRef} />
      </div>
    </motion.div>
  )
}


function LaunchSettings({
  instanceId,
  memory,
  width,
  height,
  fullscreen,
  onSave
}: {
  instanceId: string
  memory?: number
  width?: number
  height?: number
  fullscreen?: boolean
  onSave: (patch: { memory?: number; width?: number; height?: number; fullscreen?: boolean }) => Promise<void>
}): JSX.Element {
  const globalRam = useSettings((s) => s.ram)
  const globalWidth = useSettings((s) => s.gameWidth)
  const globalHeight = useSettings((s) => s.gameHeight)
  const globalFullscreen = useSettings((s) => s.fullscreen)

  const [ownMemory, setOwnMemory] = useState(memory !== undefined)
  const [mem, setMem] = useState(memory ?? globalRam)
  const [w, setW] = useState(width ?? globalWidth)
  const [h, setH] = useState(height ?? globalHeight)
  const [fs, setFs] = useState(fullscreen ?? globalFullscreen)
  const [saving, setSaving] = useState(false)

  const save = async (): Promise<void> => {
    setSaving(true)
    await onSave({
      memory: ownMemory ? mem : undefined,
      width: w,
      height: h,
      fullscreen: fs
    })
    setSaving(false)
  }

  return (
    <motion.div
      key={instanceId}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.24 }}
      className="max-w-[560px] space-y-3"
    >
      <div className="panel space-y-4 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[13px] font-medium text-[var(--text)]">{T('Своя память для сборки')}</div>
            <div className="mt-0.5 text-[11.5px] text-[var(--text-mute)]">{T('Если выключено - берётся общая память из настроек лаунчера')}</div>
          </div>
          <Toggle checked={ownMemory} onChange={setOwnMemory} label={T('Своя память')} />
        </div>

        {ownMemory && (
          <div>
            <div className="mb-2 flex items-center justify-between text-[12.5px]">
              <span className="text-[var(--text-dim)]">{T('Память для игры')}</span>
              <span className="font-medium text-[var(--text)]">{T('{v} ГБ', { v: (mem / 1024).toFixed(0) })}</span>
            </div>
            <input
              type="range"
              min={1024}
              max={16384}
              step={512}
              value={mem}
              onChange={(e) => setMem(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[12px] text-[var(--text-dim)]">{T('Ширина окна')}</span>
            <input
              type="number"
              min={640}
              max={7680}
              value={w}
              onChange={(e) => setW(Number(e.target.value))}
              className="h-9 w-full rounded-[10px] border border-[var(--stroke)] bg-white/4 px-3 text-[13px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[12px] text-[var(--text-dim)]">{T('Высота окна')}</span>
            <input
              type="number"
              min={480}
              max={4320}
              value={h}
              onChange={(e) => setH(Number(e.target.value))}
              className="h-9 w-full rounded-[10px] border border-[var(--stroke)] bg-white/4 px-3 text-[13px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="text-[13px] text-[var(--text)]">{T('Полноэкранный режим')}</div>
          <Toggle checked={fs} onChange={setFs} label={T('Полноэкранный режим')} />
        </div>
      </div>

      <Button
        variant="primary"
        size="sm"
        icon={<RefreshCw className="size-4" />}
        loading={saving}
        onClick={() => {
          void save()
        }}
      >{T('Сохранить настройки')}</Button>
    </motion.div>
  )
}
