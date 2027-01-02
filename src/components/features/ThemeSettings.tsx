import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Check, ImagePlus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Row, Segmented } from '@/components/ui/Controls'
import { useSettings, type Theme } from '@/store/settings'
import { T } from '@/lib/t'

import { paintAccent } from '@/useTheme'
import { palettes } from '@/lib/themes'

function CustomColor({accent}:{accent:string}) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(()=>{
    const el = input.current!
    el.value = accent
    let frame = 0
    let timer = 0
    const preview = () => {
      if (!frame) frame = requestAnimationFrame(()=>{ frame = 0; paintAccent(el.value) })
    }
    const commit = () => {
      clearTimeout(timer)
      timer = window.setTimeout(()=>{
        useSettings.setState({customAccent:el.value, accentColor:el.value})
      },100)
    }
    el.addEventListener('input',preview)
    el.addEventListener('change',commit)
    return ()=>{
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      if (el.value !== accent && useSettings.getState().accentColor === accent) {
        useSettings.setState({customAccent:el.value,accentColor:el.value})
      }
      el.removeEventListener('input',preview)
      el.removeEventListener('change',commit)
    }
  },[accent])
  return <label className="theme-custom">
    <input aria-label="Свой цвет" type="color" ref={input} defaultValue={accent}/>
    {T('Свой цвет')}
  </label>
}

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
      <div className="theme-gallery">
        {(Object.keys(palettes) as Theme[]).map(id=>{
          const {name,base,accent,surface,raised,text} = palettes[id]
          return <button type="button" key={id} aria-pressed={s.theme===id} style={{background:base,color:text}}
            onClick={()=>useSettings.setState({theme:id,accentColor:accent,panelOpacity:id==='light'?.88:.78,panelBlur:16})}>
            <span className="theme-name">
              {name}
              {s.theme===id && <Check size={15} strokeWidth={2.2} aria-hidden/>}
            </span>
            <span className="theme-swatches" aria-hidden>
              {[surface,raised,accent,text].map(color=><i key={color} style={{background:color}}/>)}
            </span>
          </button>
        })}
      </div>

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
          <CustomColor accent={s.accentColor}/>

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
