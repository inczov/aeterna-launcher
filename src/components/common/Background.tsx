import { useSettings } from '@/store/settings'

interface Flake {

  x: number

  size: number

  delay: number

  duration: number
  opacity: number

  sway: number

  blur: number
}

const rnd = (seed: number): (() => number) => {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

const FLAKES: Flake[] = (() => {
  const r = rnd(20)
  const out: Flake[] = []
  const push = (
    count: number,
    size: [number, number],
    duration: [number, number],
    opacity: [number, number],
    blur: number,
    sway: [number, number]
  ): void => {
    for (let i = 0; i < count; i++) {
      out.push({
        x: r() * 100,
        size: size[0] + r() * (size[1] - size[0]),
        delay: -r() * duration[1],
        duration: duration[0] + r() * (duration[1] - duration[0]),
        opacity: opacity[0] + r() * (opacity[1] - opacity[0]),
        sway: (sway[0] + r() * (sway[1] - sway[0])) * (r() > 0.5 ? 1 : -1),
        blur
      })
    }
  }
  push(22, [1.5, 2.5], [48, 74], [0.25, 0.45], 0, [8, 18])
  push(13, [2.5, 4], [32, 48], [0.45, 0.7], 0.3, [12, 26])
  push(6, [4.5, 7], [22, 32], [0.75, 0.95], 0.9, [18, 34])
  return out
})()

export function Background(): JSX.Element {
  const snow = useSettings((s) => s.snow)
  const theme = useSettings((s) => s.theme)

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--bg)]">

      {snow && theme === 'dark' &&
        FLAKES.map((f, i) => (
          <span
            key={i}
            className="snowflake"
            style={{
              left: `${f.x}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              filter: f.blur ? `blur(${f.blur}px)` : undefined,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              ['--sway' as string]: `${f.sway}px`
            }}
          />
        ))}


      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 46% at 50% 108%, rgba(var(--accent-rgb),0.06), transparent 62%)'
        }}
      />


      <div
        className="absolute inset-0 background-vignette"
        style={{
          background:
            'radial-gradient(ellipse 90% 70% at 50% 42%, transparent 34%, rgba(0,0,0,0.32) 100%)'
        }}
      />
    </div>
  )
}
