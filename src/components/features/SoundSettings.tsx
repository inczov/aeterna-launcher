import { useState } from 'react'
import { motion } from 'framer-motion'
import { Music4, Play, Volume2 } from 'lucide-react'
import clsx from 'clsx'
import { Row, Slider, Toggle } from '@/components/ui/Controls'
import { Button } from '@/components/ui/Button'
import { sfx } from '@/lib/sound'
import { useT } from '@/lib/i18n'
import type { Settings } from '@/store/settings'

type PlayableKey = Exclude<keyof typeof sfx, 'configure' | 'toggle'>

const SAMPLES: PlayableKey[] = [
  'hover',
  'click',
  'press',
  'open',
  'page',
  'success',
  'error',
  'launch'
]

export function SoundSettings({
  s,
  set
}: {
  s: Settings
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void
}): JSX.Element {
  const t = useT()
  const [playing, setPlaying] = useState<string | null>(null)

  const playSample = (key: PlayableKey): void => {
    sfx[key]()
  }

  const preview = (key: PlayableKey, label: string): void => {
    playSample(key)
    setPlaying(label)
    window.setTimeout(() => setPlaying(null), 700)
  }

  return (
    <>
      <div className="px-5 pb-4 pt-5">
        <div className="flex items-center gap-2">
          <Music4 className="size-4 text-[var(--accent-2)]" />
          <div className="h2">{t('sound.title')}</div>
        </div>
        <div className="mt-0.5 text-[12px] text-[var(--text-mute)]">{t('sound.desc')}</div>
      </div>

      <Row title={t('sound.sounds')} description={t('sound.soundsDesc')}>
        <Toggle checked={s.sounds} onChange={(v) => set('sounds', v)} label={t('sound.toggle')} />
      </Row>

      <Row title={t('sound.volume')} description={t('sound.volumeDesc')}>
        <div className="flex items-center gap-3">
          <Volume2 className="size-4 shrink-0 text-[var(--text-dim)]" />
          <Slider
            value={Math.round(s.volume * 100)}
            min={0}
            max={100}
            onChange={(v) => set('volume', v / 100)}
            format={(v) => `${v}%`}
            className="w-[200px]"
          />
        </div>
      </Row>

      <div className="divider" />

      <div className="px-5 py-5">
        <div className="mb-3 text-[13px] font-medium text-[var(--text)]">{t('sound.preview')}</div>
        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((key) => {
            const label = t(`sound.${key}`)
            return (
              <motion.button
                key={key}
                type="button"
                data-no-global-motion
                whileTap={s.sounds ? { scale: 0.96 } : undefined}
                onClick={() => preview(key, label)}
                disabled={!s.sounds}
                className={clsx(
                  'flex items-center gap-2 rounded-[10px] border px-3 py-2 text-[12.5px] font-medium transition-colors',
                  playing === label
                    ? 'border-transparent bg-white/12 text-[var(--text)]'
                    : 'border-[var(--stroke)] bg-white/4 text-[var(--text-dim)] hover:bg-white/8',
                  !s.sounds && 'pointer-events-none opacity-40'
                )}
              >
                <Play
                  className={clsx(
                    'size-3.5',
                    playing === label && 'fill-current text-[var(--accent-2)]'
                  )}
                />
                {label}
              </motion.button>
            )
          })}
        </div>

        {s.sounds && (
          <div className="mt-4">
            <Button
              variant="soft"
              size="sm"
              onClick={() => {
                SAMPLES.forEach((key, i) =>
                  window.setTimeout(() => playSample(key), i * 850)
                )
              }}
            >
              {t('sound.previewAll')}
            </Button>
          </div>
        )}
      </div>
    </>
  )
}
