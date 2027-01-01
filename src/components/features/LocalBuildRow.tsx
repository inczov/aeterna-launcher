import { motion } from 'framer-motion'
import {
  Archive,
  Check,
  ChevronRight,
  Copy,
  Download,
  GripVertical,
  Info,
  MoreHorizontal,
  Pencil,
  Play,
  Trash2,
  Wrench
} from 'lucide-react'
import clsx from 'clsx'
import type { Instance } from '@/types'
import { Button, IconButton } from '@/components/ui/Button'
import { Menu } from '@/components/ui/Menu'
import { pluralize } from '@/lib/format'
import { collectDropItems, type DropItem } from '@/lib/fileDrop'
import { useUi } from '@/store/ui'

import { T } from '@/lib/t'
export function LocalBuildRow({
  build,
  index,
  total,
  installing,
  installPercent,
  onOpen,
  onPlay,
  onInstall,
  onRepair,
  onEdit,
  onDuplicate,
  onExport,
  onRemove,
  onMove,
  onDropFiles,
  onSelectActive,
  active
}: {
  build: Instance
  index: number
  total: number

  installing?: boolean

  installPercent?: number

  active?: boolean
  onOpen: () => void
  onPlay: () => void
  onInstall: () => void
  onRepair: () => void
  onEdit: () => void
  onDuplicate: () => void
  onExport: () => void
  onRemove: () => void
  onMove: (from: number, to: number) => void
  onDropFiles: (items: DropItem[]) => void
  onSelectActive: () => void
}): JSX.Element {
  return (
    <motion.div
      layout
      onClick={(e) => {

        const target = e.target as HTMLElement
        if (target.closest('button, [draggable="true"], [data-portal-menu]')) return
        onOpen()
      }}
      onDragOver={(e) => {
        e.preventDefault()
        const hasFiles = Array.from(e.dataTransfer.types).includes('Files')
        e.dataTransfer.dropEffect = hasFiles ? 'copy' : 'move'
        if (hasFiles) useUi.getState().setDropTarget({ instanceId: build.id, kind: 'mods' })
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          useUi.getState().setDropTarget(null)
        }
      }}
      onDrop={(e) => {
        e.preventDefault()
        useUi.getState().setDropTarget(null)
        if (e.dataTransfer.files?.length) {
          (e.nativeEvent as DragEvent & { aeternaHandled?: boolean }).aeternaHandled = true
          void collectDropItems(e.dataTransfer).then((items) => onDropFiles(items))
          return
        }
        const from = Number(e.dataTransfer.getData('text/plain'))
        if (!Number.isNaN(from) && from !== index) onMove(from, index)
      }}
      className={clsx(
        'group flex cursor-pointer items-center gap-3 rounded-[12px] border border-[var(--stroke)] bg-white/3 px-3 py-2.5',
        'transition-colors hover:border-[var(--stroke-strong)] hover:bg-white/5'
      )}
    >

      <span
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', String(index))
          e.dataTransfer.effectAllowed = 'move'
        }}
        title={T('Перетащи, чтобы поменять местами')}
        className="cursor-grab text-[var(--text-mute)] transition-colors hover:text-[var(--text-dim)] active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </span>

      {build.iconUrl && (
        <div className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-white/6">
          <img
            src={build.iconUrl}
            alt=""
            loading="lazy"
            className="relative size-[76%] rounded-[6px] object-contain"
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
        </div>
      )}

      <div className="min-w-0 grow">
        <div className="flex items-center gap-2">
          <span className="truncate text-[14px] font-medium tracking-[-0.01em] text-[var(--text)]">
            {build.name}
          </span>
          {build.installed && (
            <span className="shrink-0 rounded-[6px] border border-[rgba(var(--success-rgb),0.45)] px-1.5 py-px text-[10.5px] font-medium text-[var(--success)]">{T('Установлена')}</span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[12px]">
          <span className="font-medium text-[var(--text)]">{build.versionId || '-'}</span>
          <span className="text-[var(--text-mute)]">/</span>
          <span className="text-[var(--text-dim)]">
            {build.loader}
            {build.loaderVersion ? ` ${build.loaderVersion}` : ''}
          </span>
          {build.mods > 0 && (
            <>
              <span className="text-[var(--text-mute)]">/</span>
              <span className="font-medium text-[var(--accent-2)]">
                {pluralize(build.mods, [T('мод'), T('мода'), T('модов')])}
              </span>
            </>
          )}
        </div>
      </div>


      {build.installed ? (
        <Button
          variant="primary"
          size="sm"
          icon={<Play className="size-3.5 fill-current" />}
          onClick={(e) => {
            e.stopPropagation()
            onPlay()
          }}
        >{T('Играть')}</Button>
      ) : installing ? (
        <Button
          variant="soft"
          size="sm"
          loading
          onClick={(e) => {
            e.stopPropagation()
          }}
        >{T('Установка {v}%', { v: installPercent ?? 0 })}</Button>
      ) : (
        <Button
          variant="soft"
          size="sm"
          icon={<Download className="size-3.5" />}
          onClick={(e) => {
            e.stopPropagation()
            onInstall()
          }}
        >{T('Установить')}</Button>
      )}


      <Menu
        side="down"
        width={252}
        items={[
          { key: 'about', label: T('О сборке'), icon: <Info className="size-4" />, onSelect: onOpen },
          {
            key: 'active',
            label: T('Выбран'),
            icon: <Check className="size-4" />,
            active,
            onSelect: onSelectActive
          },
          {
            key: 'install',
            label: T('Установить'),
            icon: <Download className="size-4" />,
            separatorBefore: true,
            onSelect: onInstall
          },
          { key: 'play', label: T('Играть'), icon: <Play className="size-4" />, onSelect: onPlay },
          { key: 'repair', label: T('Починить'), icon: <Wrench className="size-4" />, onSelect: onRepair },
          {
            key: 'edit',
            label: T('Редактировать сборку'),
            icon: <Pencil className="size-4" />,
            separatorBefore: true,
            onSelect: onEdit
          },
          {
            key: 'duplicate',
            label: T('Дублировать сборку'),
            icon: <Copy className="size-4" />,
            onSelect: onDuplicate
          },
          {
            key: 'export',
            label: T('Экспортировать'),
            icon: <Archive className="size-4" />,
            trailing: <ChevronRight className="size-4" />,
            onSelect: onExport
          },
          {
            key: 'remove',
            label: T('Удалить сборку'),
            icon: <Trash2 className="size-4" />,
            danger: true,
            separatorBefore: true,
            onSelect: onRemove
          }
        ]}
        trigger={({ open, toggle }) => (
          <IconButton
            label={T('Действия')}
            active={open}
            className="size-8"
            onClick={(e) => {
              e.stopPropagation()
              toggle()
            }}
          >
            <MoreHorizontal className="size-4" />
          </IconButton>
        )}
      />

      <span className="sr-only">{T('Сборка {v} из {total}', { v: index + 1, total })}</span>
    </motion.div>
  )
}
