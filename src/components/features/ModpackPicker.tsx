import { useEffect, useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Controls'
import { statsApi } from '@/lib/api'
import { useDebounced } from '@/lib/hooks'
import { formatCount } from '@/lib/format'
import { sfx } from '@/lib/sound'
import type { LiveModpack } from '../../../electron/preload/index'

import { T } from '@/lib/t'
export function ModpackPicker({
  open,
  onClose,
  onPick
}: {
  open: boolean
  onClose: () => void
  onPick: (pack: LiveModpack) => void
}): JSX.Element {
  const [packs, setPacks] = useState<LiveModpack[]>([])
  const [loading, setLoading] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const debounced = useDebounced(query)

  useEffect(() => {
    if (!open) return
    let alive = true
    setLoading(true)
    void statsApi
      .modpacks()
      .then((reply) => {
        if (!alive) return
        setPacks(reply.data ?? [])
        setWarning(reply.warning ?? null)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [open])

  const visible = useMemo(() => {
    const q = debounced.trim().toLowerCase()
    if (!q) return packs
    return packs.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.loader.toLowerCase().includes(q)
    )
  }, [packs, debounced])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={T('Установить модпак')}
      description={T('Выберите модпак из каталога Modrinth - он станет отдельной сборкой.')}
      width={720}
    >
      <div className="px-6 pb-6">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={T('Поиск по названию…')}
          icon={<Search className="size-4" />}
        />

        {warning && (
          <div className="mt-3 text-[12px] text-[var(--warn)]">{warning}</div>
        )}

        <div className="mt-4 max-h-[46vh] space-y-2 overflow-y-auto pr-1">
          {loading && packs.length === 0 ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-[62px] rounded-[12px] bg-white/4" />
            ))
          ) : (
            visible.map((pack) => (
              <button
                key={pack.id}
                type="button"
                onMouseEnter={() => sfx.hover()}
                onClick={() => {
                  sfx.click()
                  onPick(pack)
                }}
                className="flex w-full items-center gap-3 rounded-[12px] border border-[var(--stroke)] bg-white/3 p-2.5 text-left transition-colors hover:border-[var(--stroke-strong)] hover:bg-white/6"
              >
                {pack.iconUrl ? (
                  <img
                    src={pack.iconUrl}
                    alt=""
                    loading="lazy"
                    className="size-10 shrink-0 rounded-[10px] object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none'
                    }}
                  />
                ) : (
                  <span className="size-10 shrink-0 rounded-[10px] bg-white/6" />
                )}
                <span className="min-w-0 grow">
                  <span className="block truncate text-[13.5px] font-medium text-[var(--text)]">
                    {pack.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[11.5px] text-[var(--text-mute)]">{T('{author} · {loader} · {v} загрузок', { author: pack.author, loader: pack.loader, v: formatCount(pack.downloads) })}</span>
                </span>
                <Download className="size-4 shrink-0 text-[var(--text-mute)]" />
              </button>
            ))
          )}

          {!loading && visible.length === 0 && (
            <div className="py-8 text-center text-[12.5px] text-[var(--text-mute)]">{T('Ничего не найдено')}</div>
          )}
        </div>

        <div className="mt-4 flex justify-end">
          <Button variant="ghost" onClick={onClose}>{T('Отмена')}</Button>
        </div>
      </div>
    </Modal>
  )
}
