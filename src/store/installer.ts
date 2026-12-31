import { create } from 'zustand'
import type { InstallProgress } from '@/types'
import { gameApi } from '@/lib/api'
import { useUi } from '@/store/ui'

import { T } from '@/lib/t'
interface InstallerStore {
  progress: InstallProgress | null

  active: boolean

  listen: () => () => void
  clear: () => void
}

const RUNNING: InstallProgress['phase'][] = ['planning', 'downloading', 'natives', 'loader']

export const useInstaller = create<InstallerStore>((set) => {

  let lastLoggedAt = 0
  let lastLoggedFile = ''
  let lastPhase = ''

  const log = (p: InstallProgress): void => {
    const ui = useUi.getState()
    const now = Date.now()
    const percent = Math.round(p.progress * 100)

    if (p.phase === 'planning' && lastPhase !== 'planning') {

      const lastText = ui.logs[ui.logs.length - 1]?.text
      if (lastText !== T('=== Aeterna · установка {versionId} ===', { versionId: p.versionId })) {
        ui.addLog('INFO', T('=== Aeterna · установка {versionId} ===', { versionId: p.versionId }))
      }
      ui.addLog('INFO', T('Читаем манифест версий…'))
    }


    const fileChanged = p.file !== lastLoggedFile
    if (p.phase === 'downloading' && fileChanged) {
      if (lastPhase !== 'downloading' || now - lastLoggedAt > 340) {
        ui.addLog('INFO', T('Скачивается: {file} - {percent}%', { file: p.file, percent }))
        lastLoggedAt = now
        lastLoggedFile = p.file
      }
    }

    if (p.phase === 'natives' && lastPhase !== 'natives') {
      ui.addLog('INFO', T('Распаковываем нативные библиотеки…'))
    }

    if (p.phase === 'loader' && lastPhase !== 'loader') {
      ui.addLog('INFO', p.label ?? T('Ставим загрузчик для {versionId}…', { versionId: p.versionId }))
      lastLoggedFile = ''
    }

    if (p.phase === 'done' && lastPhase !== 'done') {
      ui.addLog('INFO', p.label ?? T('Minecraft {versionId} установлен', { versionId: p.versionId }))
    }

    if (p.phase === 'cancelled' && lastPhase !== 'cancelled') {
      ui.addLog('WARN', T('Установка отменена'))
    }

    if (p.phase === 'error' && lastPhase !== 'error') {
      ui.addLog('ERROR', p.error ?? p.file)
    }

    lastPhase = p.phase
  }

  const apply = (progress: InstallProgress): void => {
    set({ progress, active: RUNNING.includes(progress.phase) })
    log(progress)
  }

  return {
    progress: null,
    active: false,

    listen: () => {
      const off = gameApi.onInstallProgress(apply)


      void gameApi
        .installStatus()
        .then((status) => {
          if (!status.installing || !status.progress) return

          if (!useInstaller.getState().progress) apply(status.progress)
        })
        .catch(() => {
        })

      return off
    },

    clear: () => {
      lastLoggedAt = 0
      lastLoggedFile = ''
      lastPhase = ''
      set({ progress: null, active: false })
    }
  }
})


export function installTitle(progress: InstallProgress): string {

  if (progress.label) return progress.label

  switch (progress.phase) {
    case 'planning':
      return T('Готовим Minecraft {versionId}', { versionId: progress.versionId })
    case 'downloading':
      return T('Скачивается Minecraft {versionId}', { versionId: progress.versionId })
    case 'natives':
      return T('Распаковываем библиотеки {versionId}', { versionId: progress.versionId })
    case 'loader':
      return T('Ставим загрузчик для {versionId}', { versionId: progress.versionId })
    case 'done':
      return T('Minecraft {versionId} установлен', { versionId: progress.versionId })
    case 'cancelled':
      return T('Установка отменена')
    case 'error':
      return T('Не удалось установить Minecraft {versionId}', { versionId: progress.versionId })
    default:
      return `Minecraft ${progress.versionId}`
  }
}
