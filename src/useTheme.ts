import { useLayoutEffect } from 'react'
import { useSettings } from './store/settings'
import { palettes } from './lib/themes'

export function paintAccent(hex: string) {
  if (!/^#[a-f0-9]{6}$/i.test(hex)) return
  const style = document.documentElement.style
  const [r,g,b] = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
  const [red,green,blue] = [r,g,b].map(n=>n<11?n/3294.6:((n/255+.055)/1.055)**2.4)
  style.setProperty('--accent',hex)
  style.setProperty('--accent-2',hex)
  style.setProperty('--accent-rgb',[r,g,b].join(','))
  style.setProperty('--btn-primary-bg',hex)
  style.setProperty('--btn-primary-fg',.2126*red+.7152*green+.0722*blue>.179?'#101015':'#fff')
  if (parent !== window) parent.postMessage({accent:hex,ink:style.getPropertyValue('--btn-primary-fg')},location.origin)
  style.setProperty('--btn-primary-hover','color-mix(in srgb,var(--accent),white 10%)')
}

export function useTheme() {
  const theme = useSettings(s=>s.theme)
  const accent = useSettings(s=>s.accentColor)
  const opacity = useSettings(s=>s.panelOpacity)
  const blur = useSettings(s=>s.panelBlur)
  const image = useSettings(s=>s.backgroundImage)
  useLayoutEffect(()=>{
    const root = document.documentElement
    const {base,surface,raised,text} = palettes[theme] ?? palettes.dark
    root.dataset.theme = theme
    root.style.colorScheme = theme==='light'?'light':'dark'
    root.style.setProperty('--base',base)
    root.style.setProperty('--surface',surface)
    root.style.setProperty('--raised',raised)
    root.style.setProperty('--ink',text)
  },[theme])
  useLayoutEffect(()=>paintAccent(accent),[accent])
  useLayoutEffect(()=>{
    const root = document.documentElement
    root.style.setProperty('--panel-blur',blur+'px')
    root.style.setProperty('--opacity',opacity*100+'%')
  },[opacity,blur])
  useLayoutEffect(()=>{
    const root = document.documentElement
    if (image && image.length <= 28*1024*1024) {
      root.style.setProperty('--custom-bg','url("'+image.replace(/"/g,'%22')+'")')
      root.dataset.customBg='1'
    } else {
      root.style.removeProperty('--custom-bg')
      delete root.dataset.customBg
    }
  },[image])
}
