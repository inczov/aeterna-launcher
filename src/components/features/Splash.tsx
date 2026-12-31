import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { LogoMark } from '@/components/Logo'
import { useUi } from '@/store/ui'
import { sfx } from '@/lib/sound'
import { createFrameGate } from '@/lib/frameRate'

import { T } from '@/lib/t'
const STEPS = [
  T('Инициализация ядра лаунчера…'),
  T('Проверка файлов сборки…'),
  T('Загрузка профиля аккаунта…'),
  T('Подготовка окружения…'),
  T('Готово')
]

export function Splash(): JSX.Element | null {
  const booted = useUi((s) => s.booted)
  const finishBoot = useUi((s) => s.finishBoot)
  const [progress, setProgress] = useState(0)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    const total = 1900
    const start = performance.now()
    let raf = 0
    let done = false
    const frame = createFrameGate()

    const finish = (): void => {
      if (done) return
      done = true
      setHidden(true)
      finishBoot()
    }

    const tick = (now: number): void => {
      const t = Math.min(1, (now - start) / total)

      if (!frame(now) && t < 1) {
        raf = requestAnimationFrame(tick)
        return
      }
      const eased = 1 - Math.pow(1 - t, 2.2)
      setProgress(eased)
      if (t < 1) raf = requestAnimationFrame(tick)
      else {
        sfx.success()
        window.setTimeout(finish, 260)
      }
    }

    raf = requestAnimationFrame(tick)

    const guard = window.setTimeout(finish, 4000)

    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(guard)
    }
  }, [finishBoot])

  if (booted && hidden) return null

  const step = STEPS[Math.min(STEPS.length - 1, Math.floor(progress * STEPS.length))]

  return (
    <AnimatePresence>
      {!booted && (
        <motion.div
          className="fixed inset-0 z-[500] grid place-items-center bg-[var(--chrome)]"
          exit={{ opacity: 0, scale: 1.06, filter: 'blur(10px)' }}
          transition={{ duration: 0.55, ease: [0.65, 0, 0.35, 1] }}
        >
          <motion.div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 60% 45% at 50% 50%, rgba(var(--accent-rgb),0.22), transparent 70%)'
            }}
            animate={{ opacity: [0.5, 1, 0.5], scale: [0.96, 1.04, 0.96] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          />

          {[
            [12, 18, 0.55],
            [20, 64, 0.3],
            [30, 30, 0.4],
            [44, 12, 0.5],
            [58, 26, 0.35],
            [68, 70, 0.3],
            [78, 22, 0.5],
            [86, 44, 0.4],
            [92, 16, 0.55],
            [25, 82, 0.25]
          ].map(([x, y, o]) => (
            <span
              key={`${x}-${y}`}
              className="absolute h-[2px] w-[2px] rounded-full bg-white"
              style={{ left: `${x}%`, top: `${y}%`, opacity: o }}
            />
          ))}

          <div className="relative flex flex-col items-center">
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.86 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <motion.div
                animate={{ y: [0, -7, 0] }}
                transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
              >
                <LogoMark size={82} />
              </motion.div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18, duration: 0.5 }}
              className="mt-7 text-[26px] font-medium tracking-[-0.045em] text-[var(--text)]"
            >
              Aeterna
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="mt-1.5 text-[12px] text-[var(--text-mute)]"
            >
              Minecraft Launcher
            </motion.div>

            <motion.div
              initial={{ opacity: 0, width: 200 }}
              animate={{ opacity: 1, width: 260 }}
              transition={{ delay: 0.35, duration: 0.5 }}
              className="mt-9 h-[3px] overflow-hidden rounded-full bg-white/10"
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${progress * 100}%`,
                  background: 'rgba(var(--accent-rgb),0.7)',
                  transition: 'width 90ms linear'
                }}
              />
            </motion.div>

            <div className="mt-4 flex h-4 w-[260px] items-center justify-between text-[11px] text-[var(--text-mute)]">
              <motion.span key={step} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
                {step}
              </motion.span>
              <span className="tabular-nums">{Math.round(progress * 100)}%</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}