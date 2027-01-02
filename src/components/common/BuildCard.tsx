import { motion } from 'framer-motion'
import {
  Box,
  Check,
  Download,
  Flame,
  Grid2x2,
  Hammer,
  Layers,
  Play,
  Star,
  Users
} from 'lucide-react'
import clsx from 'clsx'
import type { LucideIcon } from 'lucide-react'
import type { Build, LoaderType } from '@/types'
import { Button, IconButton } from '@/components/ui/Button'
import { useLibrary } from '@/store/library'
import { useUi } from '@/store/ui'
import { sfx } from '@/lib/sound'
import { formatCount, formatExact, pluralize } from '@/lib/format'

import { T } from '@/lib/t'
export const LOADER_ICON: Record<LoaderType, LucideIcon> = {
  Fabric: Layers,
  Forge: Hammer,
  NeoForge: Flame,
  Quilt: Grid2x2,
  ForgeOptiFine: Hammer,
  FabricOptiFine: Layers,
  Vanilla: Box
}

export const LOADER_COLOR: Record<LoaderType, string> = {
  Fabric: '#8b7bf7',
  Forge: '#e0824a',
  NeoForge: '#f26d5e',
  Quilt: '#4aa8c4',
  ForgeOptiFine: '#e0a24a',
  FabricOptiFine: '#9b8bf7',
  Vanilla: '#9aa0b5'
}

export function BuildTile({
  build,
  size = 46
}: {
  build: Build
  size?: number
}): JSX.Element {
  if (build.iconUrl) {
    return (
      <div
        className="relative grid shrink-0 place-items-center overflow-hidden rounded-[12px]"
        style={{
          width: size,
          height: size,
          background: 'rgba(255,255,255,0.07)',
          boxShadow: 'inset 0 0 0 1px var(--stroke)'
        }}
      >
        <img
          src={build.iconUrl}
          alt=""
          loading="lazy"
          className="relative size-[74%] rounded-[6px] object-contain"
          onError={(e) => {

            e.currentTarget.style.display = 'none'
          }}
        />
      </div>
    )
  }

  if (build.iconBg && build.iconSymbol) {
    return (
      <div
        className="relative grid shrink-0 place-items-center overflow-hidden rounded-[12px]"
        style={{
          width: size,
          height: size,
          backgroundImage: `url('./icons/${build.iconBg}.png')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          boxShadow: 'inset 0 0 0 1px var(--stroke)'
        }}
      >
        <img
          src={`./icons/${build.iconSymbol}.png`}
          alt=""
          className="relative object-contain"
          style={{ width: '58%', height: '58%' }}
        />
      </div>
    )
  }

  const Icon = LOADER_ICON[build.loader]

  return (
    <div
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-[12px]"
      style={{
        width: size,
        height: size,
        background: 'rgba(255,255,255,0.07)',
        boxShadow: 'inset 0 0 0 1px var(--stroke)'
      }}
    >
      <Icon className="relative size-[52%] text-[var(--text-dim)]" />
    </div>
  )
}

export function LoaderChip({ loader }: { loader: LoaderType }): JSX.Element {
  const color = LOADER_COLOR[loader]
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-[8px] px-2 py-[3px] text-[11px] font-medium"
      style={{ background: `${color}1f`, color }}
    >
      {loader}
    </span>
  )
}


function DownloadsCounter({ build }: { build: Build }): JSX.Element {
  const tip = build.baseName
    ? T('{v} скачиваний у сборки «{baseName}» на Modrinth', { v: formatExact(build.downloads), baseName: build.baseName })
    : T('{v} скачиваний на Modrinth', { v: formatExact(build.downloads) })

  return (
    <span className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-mute)]" title={tip}>
      <Users className="size-3.5" />
      {formatCount(build.downloads)}
    </span>
  )
}

export function BuildCard({
  build,
  onInstall
}: {
  build: Build

  onInstall?: (build: Build) => void
}): JSX.Element {
  const toggleFavourite = useLibrary((s) => s.toggleBuildFavourite)
  const setInstalled = useLibrary((s) => s.setBuildInstalled)
  const toast = useUi((s) => s.toast)
  const go = useUi((s) => s.go)

  const modsText =
    build.mods === null ? T('состав уточняется') : pluralize(build.mods, [T('мод'), T('мода'), T('модов')])

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={clsx('card card-hover group relative flex flex-col overflow-hidden p-4')}
    >
      <div className="relative flex items-start gap-3.5">
        <BuildTile build={build} />
        <div className="min-w-0 grow">
          <div className="flex items-start gap-2">
            <div className="grow truncate text-[15px] font-medium tracking-[-0.02em] text-[var(--text)]">
              {build.name}
            </div>
            <IconButton
              label={build.favourite ? T('Убрать из избранного') : T('В избранное')}
              active={build.favourite}
              className="-mr-1 -mt-1 size-8"
              onClick={() => {
                sfx.toggle(!build.favourite)
                toggleFavourite(build.id)
              }}
            >
              <Star
                className={clsx('size-[16px]', build.favourite && 'fill-[var(--warn)] text-[var(--warn)]')}
              />
            </IconButton>
          </div>
          <div className="mt-0.5 truncate text-[12px] text-[var(--text-mute)]">{T('{author} · обновлено {updatedAt}', { author: build.author, updatedAt: build.updatedAt })}</div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <LoaderChip loader={build.loader} />
            <span className="rounded-[8px] bg-white/6 px-2 py-[3px] text-[11px] font-medium text-[var(--text-dim)]">
              {build.mcVersion}
            </span>
            {build.mods !== null && (
              <span className="rounded-[8px] bg-white/6 px-2 py-[3px] text-[11px] font-medium text-[var(--text-dim)]">
                {pluralize(build.mods, [T('мод'), T('мода'), T('модов')])}
              </span>
            )}
          </div>
        </div>
      </div>

      <p
        className="relative mt-3.5 line-clamp-2 text-[12.5px] leading-relaxed text-[var(--text-dim)]"
        title={build.original}
      >
        {build.description}
      </p>

      <div className="relative mt-3 flex items-center gap-2">
        <Button
          variant={build.installed ? 'soft' : 'primary'}
          size="sm"
          icon={build.installed ? <Play className="size-3.5 fill-current" /> : <Download className="size-3.5" />}
          onClick={() => {
            if (onInstall) {
              onInstall(build)
              return
            }
            if (!build.installed) {
              setInstalled(build.id, true)
              toast({
                tone: 'success',
                title: T('Сборка «{name}» установлена', { name: build.name }),
                description: `Minecraft ${build.mcVersion} · ${modsText}`
              })
            } else {
              go('play')
            }
          }}
        >
          {build.installed ? T('Играть') : T('Установить')}
        </Button>

        {build.installed && (
          <IconButton
            label={T('Снять с установки')}
            className="size-8"
            onClick={() => {
              setInstalled(build.id, false)
              toast({ tone: 'info', title: T('Сборка «{name}» снята', { name: build.name }) })
            }}
          >
            <Check className="size-4 text-[var(--success)]" />
          </IconButton>
        )}

        <div className="grow" />

        <DownloadsCounter build={build} />
      </div>


      <div className="relative mt-3 flex flex-wrap gap-1.5 border-t border-[var(--stroke)] pt-3">
        {build.tags.map((tag) => (
          <span key={tag} className="rounded-[6px] bg-white/4 px-2 py-[2px] text-[10.5px] text-[var(--text-mute)]">
            {tag}
          </span>
        ))}
        <span className="ml-auto rounded-[6px] bg-white/4 px-2 py-[2px] text-[10.5px] text-[var(--text-mute)]">
          Modrinth
        </span>
      </div>
    </motion.article>
  )
}


export function BuildRowCard({ build }: { build: Build }): JSX.Element {
  const go = useUi((s) => s.go)
  const toast = useUi((s) => s.toast)
  const setInstalled = useLibrary((s) => s.setBuildInstalled)

  return (
    <motion.button
      data-no-global-motion
      type="button"
      layout
      onMouseEnter={() => sfx.hover()}
      onClick={() =>
        build.installed
          ? go('play')
          : (setInstalled(build.id, true),
            toast({ tone: 'success', title: T('Сборка «{name}» установлена', { name: build.name }) }))
      }
      className="card card-hover relative flex w-[236px] shrink-0 flex-col overflow-hidden p-3.5 text-left"
    >
      <div className="relative flex items-center gap-3">
        <BuildTile build={build} size={40} />
        <div className="min-w-0 grow">
          <div className="truncate text-[13.5px] font-medium text-[var(--text)]">{build.name}</div>
          <div className="mt-0.5 truncate text-[11.5px] text-[var(--text-mute)]">{T('{mcVersion} · {v} загрузок', { mcVersion: build.mcVersion, v: formatCount(build.downloads) })}</div>
        </div>
      </div>
      <div className="relative mt-3 flex items-center gap-1.5">
        <LoaderChip loader={build.loader} />
        {build.installed && (
          <span className="rounded-[6px] bg-[rgba(var(--success-rgb),0.14)] px-1.5 py-[2px] text-[10.5px] font-medium text-[var(--success)]">{T('Установлена')}</span>
        )}
      </div>
    </motion.button>
  )
}
