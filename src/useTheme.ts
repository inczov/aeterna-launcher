import { useLayoutEffect } from 'react'
import { useSettings, type Theme } from './store/settings'

export const palettes: Record<Theme, [string,string,string,string]> = {
  dark: ['Eternal', '#160f18', '#f094ac', '#8e384e'],
  minimal: ['Графит', '#191b21', '#cfdae9', '#414550'],
  light: ['Фарфор', '#f3f5fc', '#5241b4', '#b5c5ee'],
  amoled: ['AMOLED', '#000000', '#ffffff', '#000000'],
  blue: ['Глубина', '#071429', '#85bbff', '#154e96'],
  aurora: ['Аврора', '#061918', '#67e9c2', '#12675a'],
  violet: ['Сумерки', '#160e2b', '#c5abff', '#5c37ae'],
  sunset: ['Янтарь', '#21140d', '#ffbc77', '#9c4126']
}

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
    const [,base,,glow] = palettes[theme] ?? palettes.dark
    root.dataset.theme = theme
    root.style.colorScheme = theme==='light'?'light':'dark'
    root.style.setProperty('--base',base)
    root.style.setProperty('--glow',glow)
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
