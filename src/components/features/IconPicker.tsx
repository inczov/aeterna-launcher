import { defaultIcon, type IconValue } from '@shared/instance-icon'
import { useRef, useState } from 'react'
import { ChevronDown, ImagePlus, RotateCcw, Ban } from 'lucide-react'
import { InstanceIcon, backgrounds, symbols, iconAsset } from '../common/InstanceIcon'
import { T } from '@/lib/t'
import '@/styles/icon-picker.css'

async function readIcon(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw new Error('Invalid image')
  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const side = Math.min(image.width, image.height)
    canvas.width = canvas.height = Math.min(side, 256)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally {
    image.close()
  }
}

export function IconPicker({ value, onChange, expanded = false }: {
  value: IconValue
  onChange: (choice: IconValue) => void
  expanded?: boolean
}) {
  const [open, setOpen] = useState(expanded)
  const [error, setError] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  function choose(choice: IconValue) {
    request.current++
    setError(false)
    onChange(choice)
  }
  async function upload(image: File) {
    const id = ++request.current
    try {
      const iconUrl = await readIcon(image)
      if (id === request.current) choose({ ...defaultIcon, iconUrl })
    } catch {
      if (id === request.current) setError(true)
    }
  }
  return <div className="icon-picker">
    <div className="flex items-center gap-2">
      <button type="button" className="flex grow items-center gap-3 text-left" aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <InstanceIcon build={value} size={open ? 58 : 40} />
        <span className="text-[13px] font-medium">{T('Иконка сборки')}</span>
        <ChevronDown size={15} className={open ? 'rotate-180' : ''} />
      </button>
      <input hidden ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => {
        const image = e.target.files?.[0]
        e.target.value = ''
        if (image) void upload(image)
      }} />
      <button type="button" title={T('Загрузить изображение')} aria-label={T('Загрузить изображение')}
        onClick={() => file.current?.click()}><ImagePlus size={17} /></button>
      <button type="button" title={T('Вернуть иконку Minecraft')} aria-label={T('Вернуть иконку Minecraft')}
        onClick={() => choose(defaultIcon)}><RotateCcw size={16} /></button>
    </div>
    {error && <p role="alert" className="mt-2 text-xs text-[var(--danger)]">{T('Выберите PNG, JPG, WebP или GIF до 5 МБ.')}</p>}
    {open && <>
      <div className="icon-grid">
        {symbols.map(id => {
          const label = id.replace('worm-', '').replace('folder_', 'Folder · ').replace('_icon', '')
          return <button type="button" key={id} title={label}
            aria-pressed={!value.iconUrl && (value.iconSymbol || 'minecraft') === id}
            onClick={() => choose({ ...defaultIcon, iconSymbol: id, iconBg: value.iconBg ?? null })}>
            <img src={iconAsset(id)} alt={label} />
          </button>
        })}
      </div>
      <p className="mt-3 text-xs text-[var(--text-mute)]">{T('Фон иконки')}</p>
      <div className="icon-grid icon-colors">
        {[null, ...backgrounds].map(id =>
          <button type="button" key={id || 'none'} aria-pressed={(value.iconBg || null) === id}
            onClick={() => choose({ ...value, iconBg: id })}>
            {id ? <img src={iconAsset(id)} alt={id.replace('bg-', '').replace('folder_', '').replace('_background', '')} />
              : <Ban size={15} aria-label={T('Без фона')} />}
          </button>
        )}
      </div>
    </>}
  </div>
}
