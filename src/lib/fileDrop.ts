import { gameApi } from '@/lib/api'
import { sfx } from '@/lib/sound'
import { T } from '@/lib/t'
import { useUi } from '@/store/ui'
import { useInstances } from '@/store/instances'
import type { BuildFileKind } from '@/types'

export interface DropItem {
  name: string
  path?: string
  data?: Uint8Array
}

export async function collectDropItems(transfer: DataTransfer): Promise<DropItem[]> {
  const files = Array.from(transfer.files ?? [])
  const items: DropItem[] = []
  for (const file of files) {
    const withPath = file as File & { path?: string }
    if (withPath.path) {
      items.push({ name: file.name, path: withPath.path })
    } else {
      items.push({ name: file.name, data: new Uint8Array(await file.arrayBuffer()) })
    }
  }
  return items
}

export async function importDroppedFiles(
  gameDir: string,
  instanceId: string,
  instanceName: string,
  kind: BuildFileKind,
  items: DropItem[]
): Promise<void> {
  if (!items.length) return
  const toast = useUi.getState().toast
  try {
    const reply = await gameApi.importInstanceFiles(gameDir, instanceId, kind, items)
    if (!reply.ok) {
      sfx.error()
      toast({ tone: 'error', title: T('Не удалось добавить файлы'), description: reply.message })
      return
    }
    if (reply.imported === 0) {
      toast({
        tone: 'warn',
        title: T('Ничего не добавлено'),
        description: T('Поддерживаются только файлы для этой папки сборки.')
      })
      return
    }
    sfx.success()
    toast({
      tone: 'success',
      title: T('Добавлено в «{name}»: {n}', { name: instanceName, n: reply.imported }),
      description: reply.names.slice(0, 3).join(', ') + (reply.names.length > 3 ? '…' : '')
    })
    if (reply.skipped > 0) {
      toast({ tone: 'warn', title: T('Пропущено файлов: {n}', { n: reply.skipped }) })
    }
    void useInstances.getState().refresh()
  } catch (err) {
    sfx.error()
    toast({
      tone: 'error',
      title: T('Не удалось добавить файлы'),
      description: err instanceof Error ? err.message : String(err)
    })
  }
}
