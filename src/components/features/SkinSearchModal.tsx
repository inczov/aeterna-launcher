import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Controls'

import { T } from '@/lib/t'
export function SkinSearchModal({
  open,
  onClose,
  onFind
}: {
  open: boolean
  onClose: () => void

  onFind: (nickname: string) => Promise<string | null>
}): JSX.Element {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setName('')
    setError(null)
    setBusy(false)
  }, [open])

  const submit = async (): Promise<void> => {
    const nickname = name.trim()
    if (!nickname) {
      setError(T('Введите ник игрока'))
      return
    }
    setBusy(true)
    setError(null)
    const message = await onFind(nickname)
    setBusy(false)
    if (message) setError(message)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={T('Найти скин по нику')}
      description={T('Ник игрока с Minecraft - текстура загрузится и будет установлена на этот аккаунт.')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{T('Отмена')}</Button>
          <Button
            variant="primary"
            loading={busy}
            icon={<Search className="size-4" />}
            onClick={() => void submit()}
          >{T('Найти и поставить')}</Button>
        </>
      }
    >
      <div className="px-6 pb-6">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={T('Ник игрока, например Steve')}
          icon={<Search className="size-4" />}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submit()
          }}
        />

        {error && (
          <p className="mt-2.5 text-[12.5px] text-[var(--danger)]">{error}</p>
        )}

        <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--text-mute)]">{T('Профиль спрашивается у Mojang по открытому адресу, ключ не нужен. Текстура берётся оттуда же, а если скин игрока закрыт - из зеркала скинов. Скин встает на профиль аккаунта: после этого он виден в игре и в списке.')}</p>
      </div>
    </Modal>
  )
}
