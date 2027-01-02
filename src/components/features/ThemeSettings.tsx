import { useRef, useState, type ChangeEvent } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Row, Segmented } from '@/components/ui/Controls'
import { useSettings, type Theme } from '@/store/settings'
import { T } from '@/lib/t'

const THEMES: { id: Theme; label: string; preview: string }[] = [
  { id: 'dark', label: 'Eternal', preview: 'linear-gradient(135deg,#1a1a1e,#070707)' },
  { id: 'minimal', label: T('Минимализм'), preview: 'linear-gradient(135deg,#26262c,#101014)' },
  { id: 'light', label: T('Светлая'), preview: 'linear-gradient(135deg,#ffffff,#e5e5e5)' },
  { id: 'amoled', label: 'AMOLED', preview: 'linear-gradient(135deg,#0a0a0a,#000000)' },
  { id: 'blue', label: T('Тёмно-синяя'), preview: 'linear-gradient(135deg,#1c3260,#070d1c)' }
]

const ACCENTS = ['#cc6985', '#60a5fa', '#34d399', '#a78bfa', '#fb923c', '#2dd4bf']

export function ThemeSettings(): JSX.Element {
  const s = useSettings()
  const fileRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')

  const onFile = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 20 * 1024 * 1024) {
      setError(T('Фон должен быть не больше 20 МБ'))
      return
    }
    setError('')
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') s.set('backgroundImage', reader.result)
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="space-y-5">
      <Row title={T('Тема')} description={T('Выбери оформление лаунчера')}>
        <div className="grid w-full max-w-[520px] grid-cols-5 gap-2">
          {THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => s.set('theme', item.id)}
              className="flex flex-col items-center gap-1.5 rounded-[12px] p-1.5 text-center transition hover:bg-white/6"
              style={{ outline: s.theme === item.id ? '2px solid var(--accent)' : '1px solid var(--stroke)' }}
            >
              <span className="h-10 w-full rounded-[8px]" style={{ background: item.preview }} />
              <span className="truncate text-[10px] text-[var(--text-dim)]">{item.label}</span>
            </button>
          ))}
        </div>
      </Row>

      <Row title={T('Акцентный цвет')} description={T('Цвет кнопок, выделения и графиков')}>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENTS.map((color) => (
            <button
              key={color}
              type="button"
              title={color}
              onClick={() => s.set('accentColor', color)}
              className="size-7 rounded-full transition hover:scale-110"
              style={{
                background: color,
                outline: s.accentColor.toLowerCase() === color ? '2px solid var(--text)' : '1px solid var(--stroke-strong)',
                outlineOffset: 2
              }}
            />
          ))}
          <label
            className="flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-[var(--stroke-strong)] px-2.5 py-1 text-[11px] text-[var(--text-dim)]"
            title={T('Свой цвет')}
          >
            <input
              type="color"
              value={s.customAccent}
              onChange={(e) => {
                s.set('customAccent', e.target.value)
                s.set('accentColor', e.target.value)
              }}
              className="size-4 cursor-pointer border-0 bg-transparent p-0"
            />
            {T('свой')}
          </label>
        </div>
      </Row>

      <Row title={T('Прозрачность панелей')} description={T('Сделай панели полупрозрачными')}>
        <div className="flex w-full max-w-[420px] items-center gap-3">
          <input
            type="range"
            min={0.4}
            max={1}
            step={0.05}
            value={s.panelOpacity}
            onChange={(e) => s.set('panelOpacity', Number(e.target.value))}
            className="h-1.5 grow cursor-pointer accent-[var(--accent)]"
          />
          <span className="w-10 text-right text-[11px] tabular-nums text-[var(--text-dim)]">
            {Math.round(s.panelOpacity * 100)}%
          </span>
        </div>
      </Row>

      <Row title={T('Размытие за панелями')} description={T('Стекло поверх фона')}>
        <div className="flex w-full max-w-[420px] items-center gap-3">
          <input
            type="range"
            min={0}
            max={40}
            step={2}
            value={s.panelBlur}
            onChange={(e) => s.set('panelBlur', Number(e.target.value))}
            className="h-1.5 grow cursor-pointer accent-[var(--accent)]"
          />
          <span className="w-10 text-right text-[11px] tabular-nums text-[var(--text-dim)]">
            {s.panelBlur}px
          </span>
        </div>
      </Row>

      <Row title={T('Фон-картинка или GIF')} description={T('Картинка или GIF до 20 МБ')}>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept="image/*,.gif" onChange={onFile} className="hidden" />
          <Button variant="soft" size="sm" icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()}>
            {T('Загрузить фон')}
          </Button>
          {s.backgroundImage && (
            <Button variant="ghost" size="sm" icon={<Trash2 className="size-4" />} onClick={() => s.set('backgroundImage', '')}>
              {T('Убрать фон')}
            </Button>
          )}
        </div>
      </Row>
      {error && <p className="text-[12px] text-[var(--danger)]">{error}</p>}

      <Row title={T('Главный экран')} description={T('Библиотека или игровой экран')}>
        <Segmented
          value={s.homeLayout}
          layoutId="settings-home-layout"
          onChange={(v) => s.set('homeLayout', v)}
          options={[
            { value: 'library', label: T('Библиотека') },
            { value: 'play', label: T('Игровой') }
          ]}
        />
      </Row>
    </div>
  )
}
