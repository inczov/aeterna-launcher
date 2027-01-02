import { useEffect } from 'react'
import { useSettings } from './store/settings'

export function useTheme() {
  const theme = useSettings((s) => s.theme)
  const accentColor = useSettings((s) => s.accentColor)
  const panelOpacity = useSettings((s) => s.panelOpacity)
  const panelBlur = useSettings((s) => s.panelBlur)
  const backgroundImage = useSettings((s) => s.backgroundImage)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme === 'light' ? 'light' : 'dark'
  }, [theme])

  useEffect(() => {
    const root = document.documentElement
    const hex = /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#ffffff'
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    const light = 0.299 * r + 0.587 * g + 0.114 * b > 150
    root.style.setProperty('--accent', hex)
    root.style.setProperty('--accent-2', hex)
    root.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`)
    root.style.setProperty('--btn-primary-bg', hex)
    root.style.setProperty('--btn-primary-fg', light ? '#0a0a0a' : '#ffffff')
    root.style.setProperty('--btn-primary-hover', hex)
    root.style.setProperty('--panel-blur', `${panelBlur}px`)
    const base = theme === 'light' ? '255, 255, 255' : theme === 'blue' ? '12, 22, 43' : theme === 'minimal' ? '20, 20, 24' : '10, 10, 10'
    root.style.setProperty('--panel-bg', `rgba(${base}, ${panelOpacity})`)
    if (backgroundImage && backgroundImage.length <= 28 * 1024 * 1024) {
      root.style.setProperty('--custom-bg', `url("${backgroundImage.replace(/"/g, '%22')}")`)
      root.dataset.customBg = '1'
    } else {
      root.style.removeProperty('--custom-bg')
      delete root.dataset.customBg
    }
  }, [accentColor, panelOpacity, panelBlur, backgroundImage, theme])
}
