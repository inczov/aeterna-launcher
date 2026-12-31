import { useCallback, useEffect, useMemo, useState } from 'react'
import { useT } from '@/lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Boxes,
  Check,
  Download,
  LayoutGrid,
  List,
  Loader,
  RefreshCcw,
  RotateCcw,
  Search,
  Users,
  WifiOff
} from 'lucide-react'
import clsx from 'clsx'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Controls'
import { ProjectPageModal } from '@/components/features/ProjectPageModal'
import { useCatalog, type CatalogSort, type CatalogView } from '@/store/catalog'
import { useInstances, useActiveInstance } from '@/store/instances'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import { gameApi } from '@/lib/api'
import { sfx } from '@/lib/sound'
import { formatCount, formatExact } from '@/lib/format'
import type { CatalogHit } from '../../electron/preload/index'

import { T } from '@/lib/t'
const TYPE_LABEL: Record<string, string> = {
  all: T('Все'),
  mod: T('Мод'),
  modpack: T('Модпак'),
  resourcepack: T('Ресурспак'),
  shader: T('Шейдер'),
  datapack: T('Датапак')
}

const TYPE_CHIPS = ['mod', 'modpack', 'resourcepack', 'shader']

const LOADER_LABEL: Record<string, string> = {
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge',
  quilt: 'Quilt'
}

const LOADER_CHIPS = Object.keys(LOADER_LABEL)

const SORT_OPTIONS: { value: CatalogSort; label: string }[] = [
  { value: 'relevance', label: T('Релевантность') },
  { value: 'downloads', label: T('Популярность') },
  { value: 'follows', label: T('Подписки') },
  { value: 'updated', label: T('Недавно обновлённые') },
  { value: 'newest', label: T('Свежие') }
]

const NO_LOADERS = new Set(['resourcepack', 'shader', 'datapack'])

export function Mods(): JSX.Element {
  const t = useT()
  const catalog = useCatalog()
  const installModpack = useInstances((s) => s.installModpack)
  const refreshInstances = useInstances((s) => s.refresh)
  const activeInstance = useActiveInstance()
  const instances = useInstances((s) => s.instances)
  const gameDir = useSettings((s) => s.gameDir)
  const toast = useUi((s) => s.toast)

  const [draft, setDraft] = useState(catalog.query)
  const [installing, setInstalling] = useState<string | null>(null)
  const [versions, setVersions] = useState<string[]>([])


  const [present, setPresent] = useState<{ ids: Set<string>; slugs: Set<string> }>({
    ids: new Set(),
    slugs: new Set()
  })
  const activeId = activeInstance?.id ?? null

  const hits = catalog.hits

  const reloadPresent = useCallback(async (): Promise<void> => {
    if (!activeId) {
      setPresent({ ids: new Set(), slugs: new Set() })
      return
    }
    try {
      const res = await gameApi.installedProjects(gameDir, activeId)
      setPresent({ ids: new Set(res.projectIds), slugs: new Set(res.slugs) })
    } catch {
    }
  }, [gameDir, activeId])

  useEffect(() => {

    setPresent({ ids: new Set(), slugs: new Set() })
    void reloadPresent()
  }, [reloadPresent])


  const isInstalled = (hit: CatalogHit): boolean =>
    hit.projectType === 'modpack'
      ? instances.some((i) => i.modpack === hit.slug)
      : present.ids.has(hit.id) || present.slugs.has(hit.slug)

  const [pageSlug, setPageSlug] = useState<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      if (draft !== catalog.query) void useCatalog.getState().setQuery(draft)
    }, 320)
    return () => clearTimeout(timer)
  }, [draft, catalog.query])

  useEffect(() => {
    void useCatalog.getState().load(true)
  }, [])

  useEffect(() => {
    let alive = true
    void gameApi
      .manifest(gameDir)
      .then((data) => {
        if (!alive) return
        const releases = data.versions
          .filter((v) => v.type === 'release')
          .sort((a, b) => b.releaseTime.localeCompare(a.releaseTime))
          .slice(0, 60)
          .map((v) => v.id)
        setVersions(releases)
      })
      .catch(() => {

      })
    return () => {
      alive = false
    }
  }, [gameDir])

  const loaderChipsDisabled = NO_LOADERS.has(catalog.projectType)

  const versionOptions = useMemo(
    () => [
      { value: 'all', label: T('Все версии Minecraft') },
      ...versions.map((v) => ({ value: v, label: v }))
    ],
    [versions]
  )

  const typeOptions = useMemo(
    () => ['all', ...TYPE_CHIPS, 'datapack'].map((t) => ({ value: t, label: TYPE_LABEL[t] ?? t })),
    []
  )

  const loaderOptions = useMemo(
    () => [
      { value: 'all', label: T('Все загрузчики') },
      ...LOADER_CHIPS.map((l) => ({ value: l, label: LOADER_LABEL[l] }))
    ],
    []
  )

  const install = (hit: CatalogHit): void => {
    if (installing || isInstalled(hit)) return
    setInstalling(hit.slug)

    if (hit.projectType === 'modpack') {
      void installModpack(hit.slug, hit.iconUrl || null).then((instance) => {
        setInstalling(null)
        if (instance) {
          sfx.success()
          toast({
            tone: 'success',
            title: T('Сборка «{name}» установлена', { name: instance.name }),
            description: T('Она появилась в разделе «Сборки».')
          })
        } else {
          toast({ tone: 'error', title: T('Не удалось установить сборку') })
        }
      })
      return
    }

    if (!activeInstance) {
      setInstalling(null)
      toast({
        tone: 'warn',
        title: T('Нет активной сборки'),
        description: T('Сначала создайте сборку в разделе «Сборки» - файл встанет именно в неё.')
      })
      return
    }

    void gameApi
      .installProjectFile(gameDir, activeInstance.id, hit.slug, hit.projectType)
      .then((reply) => {
        setInstalling(null)
        if (reply.ok) {

          setPresent((p) => ({ ids: new Set(p.ids).add(hit.id), slugs: new Set(p.slugs).add(hit.slug) }))
          void reloadPresent()
          if (reply.already) {
            toast({
              tone: 'info',
              title: T('{title} уже установлен', { title: hit.title }),
              description: T('{file} уже лежит в сборке «{name}» - повторно не скачиваем.', { file: reply.file, name: activeInstance.name })
            })
            return
          }
          sfx.success()
          void refreshInstances()
          toast({
            tone: 'success',
            title: T('{title} установлен', { title: hit.title }),
            description: T('{file} - в папке сборки «{name}».', { file: reply.file, name: activeInstance.name })
          })
        } else {
          toast({
            tone: 'error',
            title: T('Не удалось установить «{title}»', { title: hit.title }),
            description: reply.message
          })
        }
      })
  }

  return (
    <div className="h-full overflow-y-auto p-5">
      <PageHeader
        title={t('page.mods.title')}
        subtitle={t('page.mods.subtitle')}
      />


      <section className="panel mb-4 p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={T('Поиск запрос (Sodium, Create, шейдеры…)')}
            icon={<Search className="size-4" />}
            className="min-w-[240px] grow"
          />
          <Select
            value={catalog.projectType}
            onChange={catalog.setProjectType}
            options={typeOptions}
            className="w-[150px]"
          />
          <Select
            value={catalog.loaders[0] ?? 'all'}
            onChange={(v) => catalog.setLoaders(v === 'all' ? [] : [v])}
            options={loaderOptions}
            className="w-[160px]"
          />
          <Select
            value={catalog.gameVersion}
            onChange={catalog.setGameVersion}
            options={versionOptions}
            className="w-[200px]"
          />
        </div>

        <div role="tablist" aria-label={T('Тип проекта')} className="mt-3 flex flex-wrap items-center gap-1.5">
          {['all', ...TYPE_CHIPS].map((t) => (
            <Chip
              key={t}
              layoutId="mods-type-pill"
              active={catalog.projectType === t}
              onClick={() => catalog.setProjectType(t)}
            >
              {TYPE_LABEL[t]}
            </Chip>
          ))}
        </div>

        <div
          className={clsx('mt-1.5 flex flex-wrap items-center gap-1.5', loaderChipsDisabled && 'opacity-35')}
        >
          {['all', ...LOADER_CHIPS].map((l) => {
            const active = l === 'all' ? catalog.loaders.length === 0 : catalog.loaders.includes(l)
            return (
              <Chip
                key={l}
                active={active}
                disabled={loaderChipsDisabled}
                onClick={() => {
                  if (l === 'all') catalog.setLoaders([])
                  else catalog.toggleLoader(l)
                }}
              >
                {l === 'all' ? T('Все') : LOADER_LABEL[l]}
              </Chip>
            )
          })}
        </div>
      </section>


      <div className="mb-3.5 flex flex-wrap items-center gap-3">
        <div className="grow text-[12.5px] text-[var(--text-mute)]">
          {catalog.loading && !hits.length
            ? T('Ищем на Modrinth…')
            : T('Всего совпадений: {v}', { v: formatCount(catalog.total) })}
        </div>

        <span className="rounded-[10px] bg-white/6 px-2.5 py-1.5 text-[11.5px] text-[var(--text-dim)]">{T('Провайдер: Modrinth')}</span>

        <div className="w-[190px]">
          <Select
            value={catalog.sort}
            onChange={(v) => catalog.setSort(v as CatalogSort)}
            options={SORT_OPTIONS}
          />
        </div>

        <Button
          variant="ghost"
          size="sm"
          icon={<RotateCcw className="size-4" />}
          onClick={() => {
            sfx.click()
            setDraft('')
            catalog.reset()
          }}
        >{T('Сбросить фильтры')}</Button>

        <div data-no-global-motion role="group" aria-label={T('Вид каталога')} className="relative isolate flex items-center gap-1 rounded-[12px] bg-white/5 p-1">
          {(
            [
              { v: 'grid', icon: <LayoutGrid className="size-4" />, label: T('Сеткой') },
              { v: 'list', icon: <List className="size-4" />, label: T('Списком') }
            ] as { v: CatalogView; icon: JSX.Element; label: string }[]
          ).map((item) => (
            <button
              key={item.v}
              type="button"
              aria-label={item.label}
              aria-pressed={catalog.view === item.v}
              onMouseEnter={() => sfx.hover()}
              onClick={() => {
                sfx.click()
                catalog.setView(item.v)
              }}
              className={clsx(
                'relative isolate grid size-8 place-items-center rounded-[10px] transition-colors',
                catalog.view === item.v ? 'text-[var(--text)]' : 'text-[var(--text-dim)] hover:text-[var(--text)]'
              )}
            >
              {catalog.view === item.v && (
                <motion.span
                  layoutId="mods-view-pill"
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-[9px] bg-white/10 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
                  transition={{ type: 'spring', stiffness: 560, damping: 38, mass: 0.72 }}
                />
              )}
              <span className="relative z-10">{item.icon}</span>
            </button>
          ))}
        </div>
      </div>


      {catalog.error && (
        <div className="mb-3.5 flex items-start gap-2.5 rounded-[12px] border border-[rgba(var(--warn-rgb),0.28)] bg-[rgba(var(--warn-rgb),0.09)] px-3.5 py-2.5 text-[12.5px] text-[var(--warn)]">
          <WifiOff className="mt-px size-4 shrink-0" />
          <span className="grow">{catalog.error}</span>
          <Button
            variant="ghost"
            size="sm"
            icon={<RefreshCcw className="size-4" />}
            onClick={() => void catalog.load(true)}
          >{T('Повторить')}</Button>
        </div>
      )}


      {catalog.loading && hits.length === 0 && !catalog.error ? (
        <Skeleton view={catalog.view} />
      ) : (
        <AnimatePresence mode="popLayout">
          {hits.length === 0 && !catalog.error ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="panel grid place-items-center gap-3 px-6 py-14 text-center"
            >
              <Search className="size-6 text-[var(--text-mute)]" />
              <div className="text-[14px] font-medium text-[var(--text)]">{T('Ничего не найдено')}</div>
              <p className="max-w-[42ch] text-[12.5px] text-[var(--text-mute)]">{T('Попробуй убрать часть фильтров или изменить запрос.')}</p>
            </motion.div>
          ) : (
            <motion.div
              key={catalog.view}
              layout
              className={
                catalog.view === 'grid'
                  ? 'grid grid-cols-1 gap-3.5 lg:grid-cols-2 2xl:grid-cols-3'
                  : 'flex flex-col gap-2.5'
              }
            >
              {hits.map((hit) => (
                <HitCard
                  key={hit.id}
                  hit={hit}
                  view={catalog.view}
                  installing={installing === hit.slug}
                  installed={isInstalled(hit)}
                  onInstall={() => install(hit)}
                  onOpen={() => setPageSlug(hit.slug)}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      )}


      {hits.length > 0 && hits.length < catalog.total && (
        <div className="mt-4 flex justify-center">
          <Button
            variant="soft"
            icon={
              catalog.loading ? (
                <Loader className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )
            }
            disabled={catalog.loading}
            onClick={() => void catalog.load(false)}
          >{T('Показать ещё')}</Button>
        </div>
      )}


      <ProjectPageModal
        open={pageSlug !== null}
        slug={pageSlug}
        onClose={() => setPageSlug(null)}
      />
    </div>
  )
}



function HitCard({
  hit,
  view,
  installing,
  installed,
  onInstall,
  onOpen
}: {
  hit: CatalogHit
  view: CatalogView
  installing: boolean
  installed: boolean
  onInstall: () => void
  onOpen: () => void
}): JSX.Element {
  const loaders = hit.loaders.filter((l) => LOADER_LABEL[l])
  const [broken, setBroken] = useState(false)


  const openPage = (): void => {
    sfx.click()
    onOpen()
  }

  const body = (
    <>
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-white/6 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
          {hit.iconUrl && !broken ? (
            <img
              src={hit.iconUrl}
              alt=""
              loading="lazy"
              className="size-full object-cover"
              onError={() => setBroken(true)}
            />
          ) : (
            <Boxes className="size-5 text-[var(--text-mute)]" />
          )}
        </span>

        <div className="min-w-0 grow">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13.5px] font-medium text-[var(--text)]">{hit.title}</span>
            <span className="shrink-0 rounded-[6px] bg-white/8 px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-dim)]">
              {TYPE_LABEL[hit.projectType] ?? hit.projectType}
            </span>
            <span className="hidden shrink-0 rounded-[6px] bg-white/8 px-1.5 py-0.5 text-[10.5px] text-[var(--text-dim)] sm:inline">
              Modrinth
            </span>
          </div>
          {hit.author && (
            <div className="mt-0.5 truncate text-[11.5px] text-[var(--text-mute)]">{T('от {author}', { author: hit.author })}</div>
          )}
        </div>
      </div>

      <p className="mt-2.5 line-clamp-2 min-h-[34px] text-[12px] leading-[17px] text-[var(--text-mute)]">
        {hit.description}
      </p>

      {loaders.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {loaders.slice(0, 4).map((l) => (
            <span
              key={l}
              className="rounded-[6px] bg-white/5 px-1.5 py-0.5 text-[10.5px] text-[var(--text-dim)]"
            >
              {LOADER_LABEL[l]}
            </span>
          ))}
        </div>
      )}
    </>
  )

  const footer = (
    <div className="mt-3 flex items-center gap-3">
      <span
        className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-mute)]"
        title={T('{v} скачиваний', { v: formatExact(hit.downloads) })}
      >
        <Download className="size-3.5" />
        {formatCount(hit.downloads)}
      </span>
      <span
        className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-mute)]"
        title={T('{v} подписчиков', { v: formatExact(hit.follows) })}
      >
        <Users className="size-3.5" />
        {formatCount(hit.follows)}
      </span>

      <span className="grow" />

      <Button
        size="sm"
        variant={installed ? 'ghost' : 'soft'}
        icon={
          installing ? (
            <Loader className="size-4 animate-spin" />
          ) : installed ? (
            <Check className="size-4 text-[var(--accent-2)]" />
          ) : undefined
        }
        disabled={installing || installed}
        onClick={(e) => {

          e.stopPropagation()
          onInstall()
        }}
      >
        {installing ? T('Загружаем…') : installed ? T('Установлено') : T('Установить')}
      </Button>
    </div>
  )

  if (view === 'list') {
    return (
      <motion.div
        layout
        exit={{ opacity: 0, x: -20, transition: { duration: 0.16 } }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        data-no-global-motion role="button"
        tabIndex={0}
        onClick={openPage}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            openPage()
          }
        }}
        className="card card-hover cursor-pointer p-3.5"
      >
        {body}
        {footer}
      </motion.div>
    )
  }

  return (
    <motion.div
      layout
      exit={{ opacity: 0, x: -20, transition: { duration: 0.16 } }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      data-no-global-motion role="button"
      tabIndex={0}
      onClick={openPage}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          openPage()
        }
      }}
      className="card card-hover flex h-full cursor-pointer flex-col p-3.5"
    >
      {body}
      <span className="grow" />
      {footer}
    </motion.div>
  )
}



function Skeleton({ view }: { view: CatalogView }): JSX.Element {
  return (
    <div
      className={
        view === 'grid'
          ? 'grid grid-cols-1 gap-3.5 lg:grid-cols-2 2xl:grid-cols-3'
          : 'flex flex-col gap-2.5'
      }
    >
      {Array.from({ length: 9 }).map((_, i) => (
        <div
          key={i}
          className="h-[148px] rounded-[16px] border border-[var(--stroke)] bg-white/3"
        />
      ))}
    </div>
  )
}



function Chip({
  active,
  disabled = false,
  onClick,
  children,
  layoutId
}: {
  active: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
  layoutId?: string
}): JSX.Element {
  return (
    <button
      type="button"
      role={layoutId ? 'tab' : undefined}
      aria-selected={layoutId ? active : undefined}
      disabled={disabled}
      onMouseEnter={() => sfx.hover()}
      onClick={() => {
        sfx.click()
        onClick()
      }}
      className={clsx(
        'relative isolate rounded-[10px] px-3 py-1.5 text-[12.5px] font-medium transition-colors',
        disabled && 'pointer-events-none',
        active ? 'text-[var(--text)]' : 'text-[var(--text-dim)] hover:text-[var(--text)]'
      )}
    >
      {active && layoutId && (
        <motion.span
          layoutId={layoutId}
          aria-hidden="true"
          className="absolute inset-0 -z-10 rounded-[10px] bg-white/10 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
          transition={{ type: 'spring', stiffness: 560, damping: 38, mass: 0.72 }}
        />
      )}
      {active && !layoutId && <span className="absolute inset-0 -z-10 rounded-[10px] bg-white/10" />}
      <span className="relative z-10">{children}</span>
    </button>
  )
}
