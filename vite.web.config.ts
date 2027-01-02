import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: resolve('src'),
  base: './',
  plugins: [react(), {
    name: 'landing',
    transformIndexHtml: { order: 'pre', handler: html => html.replace('./main.tsx', './landing.tsx')
      .replace('<title>Aeterna</title>', '<title>Aeterna Launcher для Minecraft</title><link rel="icon" href="../build/icon.png"><meta name="description" content="Лаунчер Minecraft Java Edition для Windows. Сборки, моды из Modrinth, статистика и темы оформления.">') }
  }],
  resolve: {
    alias: {
      '@': resolve('src'),
      '@shared': resolve('shared')
    }
  },
  server: { port: 5199, host: '127.0.0.1' }
})