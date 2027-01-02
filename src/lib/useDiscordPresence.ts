import { useEffect, useRef } from 'react'
import { discordApi } from '@/lib/api'
import { useSettings } from '@/store/settings'
import { useUi, isGameRunning } from '@/store/ui'
import { T } from '@/lib/t'

export function useDiscordPresence(): void {
  const language = useSettings((s) => s.language)
  const phase = useUi((s) => s.launch.phase)
  const last = useRef('')

  useEffect(() => {
    const running = isGameRunning(phase)
    const payload = running
      ? {
          name: 'Minecraft',
          details: T('Играет через Aeterna Launcher'),
          playing: true
        }
      : {
          name: 'Aeterna Launcher',
          playing: false
        }
    const key = JSON.stringify(payload)
    if (key === last.current) return
    last.current = key
    void discordApi.activity(payload)
  }, [language, phase])
}
