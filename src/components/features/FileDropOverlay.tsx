import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { FileUp, FolderOpen } from 'lucide-react'
import { collectDropItems, importDroppedFiles } from '@/lib/fileDrop'
import { T } from '@/lib/t'
import { useActiveInstance, useInstances } from '@/store/instances'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import type { BuildFileKind } from '@/types'

const FOLDER_LABEL: Record<BuildFileKind, string> = {
  mods: T('Моды'),
  resourcepacks: T('Ресурспаки'),
  shaderpacks: T('Шейдеры'),
  saves: T('Миры'),
  screenshots: T('Скриншоты')
}

export function FileDropOverlay(): JSX.Element | null {
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false)
  const dropTarget = useUi((s) => s.dropTarget)
  const setDropTarget = useUi((s) => s.setDropTarget)
  const activeInstance = useActiveInstance()
  const gameDir = useSettings((s) => s.gameDir)

  useEffect(() => {
    const hasFiles = (e: DragEvent): boolean =>
      Boolean(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files'))

    const onDragOver = (e: DragEvent): void => {
      if (!hasFiles(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
      setActive(true)
    }

    const onDragLeave = (e: DragEvent): void => {
      if (!e.relatedTarget) setActive(false)
    }

    const onDrop = (e: DragEvent): void => {
      setActive(false)
      if (!hasFiles(e)) return
      e.preventDefault()
      if ((e as DragEvent & { aeternaHandled?: boolean }).aeternaHandled) return
      const target = useUi.getState().dropTarget
      setDropTarget(null)
      const instance = target
        ? instanceById(target.instanceId)
        : useUi.getState().buildId
          ? instanceById(useUi.getState().buildId as string)
          : activeInstance
      if (!instance || !e.dataTransfer) return
      const kind = target?.kind ?? 'mods'
      setBusy(true)
      void collectDropItems(e.dataTransfer)
        .then((items) => importDroppedFiles(gameDir, instance.id, instance.name, kind, items))
        .finally(() => setBusy(false))
    }

    const onBlur = (): void => setActive(false)

    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDrop)
      window.removeEventListener('blur', onBlur)
    }
  }, [activeInstance, gameDir, setDropTarget])

  const instance = dropTarget
    ? instanceById(dropTarget.instanceId)
    : activeInstance
  const targetName = instance?.name ?? T('активную сборку')
  const folder = dropTarget?.kind ?? 'mods'

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
        >
          <div className="flex w-full max-w-lg flex-col items-center rounded-[20px] border-2 border-dashed border-[rgba(var(--accent-rgb),0.7)] bg-[rgba(var(--accent-rgb),0.09)] px-8 py-12 text-center shadow-[0_0_60px_rgba(var(--accent-rgb),0.18)]">
            <span className="grid size-14 place-items-center rounded-[16px] bg-[rgba(var(--accent-rgb),0.18)] text-[var(--text)]">
              <FileUp className="size-7" />
            </span>
            <div className="mt-4 text-[17px] font-semibold text-[var(--text)]">
              {busy ? T('Добавляем файлы…') : T('Отпусти, чтобы добавить в «{name}»', { name: targetName })}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-[var(--text-dim)]">
              <FolderOpen className="size-3.5" />
              {FOLDER_LABEL[folder]} · {T('Моды, ресурспаки, шейдеры, миры')}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function instanceById(id: string): { id: string; name: string } | null {
  return useInstances.getState().instances.find((i) => i.id === id) ?? null
}
