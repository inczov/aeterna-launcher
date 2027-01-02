import type { Theme } from '@/store/settings'

// Tonal references: catppuccin.com/palette, nordtheme.com, rosepinetheme.com/palette.
// Each preset has independent surface and text colors, even with a custom accent.
interface Palette {
  name: string
  base: string
  surface: string
  raised: string
  text: string
  accent: string
}

export const palettes: Record<Theme, Palette> = {
  dark: {
    name: 'Rosé Pine', base: '#191724', surface: '#1f1d2e', raised: '#2c293f', text: '#e0def4',
    accent: '#ebbcba'
  },
  minimal: {
    name: 'Nord', base: '#202631', surface: '#2e3440', raised: '#3b4252', text: '#eceff4',
    accent: '#88c0d0'
  },
  light: {
    name: 'Latte', base: '#eff1f5', surface: '#ffffff', raised: '#dce0e8', text: '#343448',
    accent: '#6849b6'
  },
  amoled: {
    name: 'AMOLED', base: '#000000', surface: '#050506', raised: '#17171b', text: '#f6f7ff',
    accent: '#e5e7ee'
  },
  blue: {
    name: 'Tokyo Night', base: '#101322', surface: '#1a1b26', raised: '#24283b', text: '#dce4ff',
    accent: '#7aa2f7'
  },
  aurora: {
    name: 'Evergreen', base: '#0d1e20', surface: '#152b2a', raised: '#203d39', text: '#e0f6ef',
    accent: '#92deb8'
  },
  violet: {
    name: 'Mocha', base: '#181825', surface: '#1e1e2e', raised: '#313244', text: '#cdd6f4',
    accent: '#cba6f7'
  },
  sunset: {
    name: 'Sahara', base: '#211714', surface: '#2e211d', raised: '#422e26', text: '#faeddd',
    accent: '#f6bc84'
  }
}
