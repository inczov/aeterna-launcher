import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { createPortal } from 'react-dom'
import { useSettings } from '@/store/settings'
import { useCardSnow, type Drift } from '@/store/cardSnow'
import { createFrameGate } from '@/lib/frameRate'

interface Ball {
  id: number
  x: number
  y: number
  vx: number
  vy: number

  r: number
  rot: number

  vrot: number
  born: number

  life: number
}

const ROLL_PULL = 40

const THROW_SPEED = 820

const GRAVITY = 1500

function makeLayers(): Drift['layers'] {

  const count = 3 + Math.floor(Math.random() * 2)
  const lean = (Math.random() * 2 - 1) * 7
  const taper = 0.85 + Math.random() * 0.3
  const layers: Drift['layers'] = []
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1)
    const width = 100 - Math.pow(t, taper) * (44 + Math.random() * 8)
    const side = lean * t * t + (Math.random() - 0.5) * 1.5
    const left = Math.min(Math.max((100 - width) / 2 + side, 0), 100 - width)
    const h = 0.32 + Math.pow(t, 0.9) * 0.62 + (Math.random() - 0.5) * 0.03
    layers.push({ left, width, h: Math.max(0.3, Math.min(1, h)) })
  }

  if (Math.random() < 0.5) {
    const width = 8 + Math.random() * 8
    const left = 50 - width / 2 + (Math.random() - 0.5) * 12
    layers.push({ left, width, h: 0.18 + Math.random() * 0.08 })
  }
  return layers
}

function pickSpot(ds: Drift[], w: number): number | null {
  const half = w / 2
  const minX = 6 + half
  const maxX = 94 - half
  if (maxX <= minX) return null
  for (let i = 0; i < 40; i++) {
    const x = minX + Math.random() * (maxX - minX)
    const clear = ds.every((d) => Math.abs(d.x - x) >= (d.w + w) / 2 + 2)
    if (clear) return x
  }
  return null
}

const NO_DRIFTS: Drift[] = []

let nextDriftId = 1

export function CardSnow({ id }: { id: string }): JSX.Element | null {
  const snow = useSettings((s) => s.snow)
  const animations = useSettings((s) => s.animations)

  const drifts = useCardSnow((s) => s.drifts[id] ?? NO_DRIFTS)
  const [balls, setBalls] = useState<Ball[]>([])
  const layer = useRef<HTMLDivElement | null>(null)

  const driftsRef = useRef<Drift[]>([])

  const ballsRef = useRef(new Map<number, Ball>())
  const ballEls = useRef(new Map<number, HTMLSpanElement>())
  const nextBall = useRef(1)

  const dirtyRef = useRef(false)

  const falling = useRef(new Set<number>())

  const driftEls = useRef(new Map<number, HTMLDivElement>())

  const humpEls = useRef(new Map<number, HTMLElement[]>())

  const dragStart = useRef<{ rect: DOMRect; box: DOMRect } | null>(null)

  const target = useRef(2 + Math.floor(Math.random() * 3))

  useEffect(() => {
    driftsRef.current = drifts

  }, [drifts])

  useEffect(() => {
    if (!snow || !animations) return undefined
    target.current = 1 + Math.floor(Math.random() * 4)
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    const settle = (): void => {
      if (!alive) return
      useCardSnow.getState().update(id, (ds) => {
        if (ds.length >= target.current) return ds

        const big = target.current === 1
        const w = big ? 42 + Math.random() * 26 : 12 + Math.random() * 44
        const x = pickSpot(ds, w)
        if (x === null) return ds
        return [
          ...ds,
          {
            id: nextDriftId++,
            x,
            w,

            w0: w * (0.2 + Math.random() * 0.18),

            hMax: 5 + (w / 100) * 18 + (big ? 3 : 0) + Math.random() * 3.5,
            layers: makeLayers(),
            born: performance.now(),

            tauW: 18 + Math.random() * 38,
            tauH: 14 + Math.random() * 28,
            stagger: 0.5 + Math.random() * 1.5
          }
        ]
      })
      timer = setTimeout(settle, 1200 + Math.random() * 1600)
    }
    timer = setTimeout(settle, 500 + Math.random() * 900)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [snow, animations, id])

  useEffect(() => {
    if (!snow || !animations) return undefined
    let raf = 0
    let last = performance.now()
    const frame = createFrameGate()
    const step = (now: number): void => {
      raf = requestAnimationFrame(step)


      if (!frame(now)) return
      const elapsed = now - last
      last = now
      const dt = Math.min(0.05, elapsed / 1000)

      for (const d of driftsRef.current) {
        if (falling.current.has(d.id)) continue
        const el = driftEls.current.get(d.id)
        if (!el) continue
        const age = (now - d.born) / 1000

        const share = d.w0 / d.w
        const sx = share + (1 - share) * (1 - Math.exp(-age / d.tauW))
        el.style.width = `${d.w * sx}%`
        el.style.left = `${d.x - (d.w * sx) / 2}%`



        let humps = humpEls.current.get(d.id)
        if (!humps) {
          humps = Array.from(el.querySelectorAll<HTMLElement>('.snow-hump'))
          humpEls.current.set(d.id, humps)
        }
        for (let i = 0; i < humps.length; i++) {
          const t = Math.max(0, age - i * d.stagger)
          const sy = 0.14 + 0.86 * (1 - Math.exp(-t / d.tauH))
          humps[i].style.transform = `scaleY(${sy.toFixed(4)})`
        }
      }


      let dirty = false
      for (const [id, b] of ballsRef.current) {
        b.vy += GRAVITY * dt
        b.vx *= Math.exp(-0.7 * dt)
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.rot += b.vrot * dt

        if (b.life <= now - b.born || b.y > window.innerHeight + 60) {
          ballsRef.current.delete(id)
          ballEls.current.delete(id)
          dirty = true
        }
      }
      if (dirty || dirtyRef.current) {
        dirtyRef.current = false
        setBalls(Array.from(ballsRef.current.values()))
      }
      for (const [id, b] of ballsRef.current) {
        const el = ballEls.current.get(id)
        if (!el) continue
        const frac = Math.max(0, Math.min(1, (b.life - (now - b.born)) / b.life))
        const scale = 0.55 + 0.45 * frac
        el.style.transform = `translate3d(${b.x - b.r}px, ${b.y - b.r}px, 0) rotate(${b.rot}deg) scale(${scale})`
        el.style.opacity = String(Math.min(1, frac * 2.2))
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [snow, animations])

  if (!snow || !animations) return null


  const burst = (cx: number, cy: number, vx: number, vy: number, width: number): void => {

    const count = 8 + Math.floor(Math.random() * 5) + Math.min(8, Math.round(width / 70))
    const sign = vx >= 0 ? 1 : -1
    for (let i = 0; i < count; i++) {
      const r = 2.2 + Math.random() * 3.8
      ballsRef.current.set(nextBall.current, {
        id: nextBall.current++,
        x: cx + (Math.random() - 0.5) * Math.min(44, Math.max(18, width * 0.4)),
        y: cy + (Math.random() - 0.5) * 10,
        vx: vx * 0.22 + (Math.random() - 0.5) * 150,


        vy: Math.max(-40, vy * 0.12) + 20 + Math.random() * 90,
        r,
        rot: Math.random() * 360,

        vrot: (Math.random() < 0.8 ? sign : -sign) * (140 + Math.random() * 300),
        born: performance.now(),
        life: 700 + Math.random() * 500
      })
    }

    if (ballsRef.current.size > 80) {
      const extra = ballsRef.current.size - 80
      let dropped = 0
      for (const id of ballsRef.current.keys()) {
        if (dropped >= extra) break
        ballsRef.current.delete(id)
        ballEls.current.delete(id)
        dropped++
      }
    }
    dirtyRef.current = true
  }


  const detach = (
    driftId: number,
    px: number,
    py: number,
    vx: number,
    vy: number,
    width: number
  ): void => {



    if (falling.current.has(driftId)) return
    falling.current.add(driftId)
    burst(px, py, vx, vy, width)
    useCardSnow.getState().update(id, (ds) => ds.filter((d) => d.id !== driftId))
  }


  const driftWidth = (d: Drift): number => {
    const rect = layer.current?.getBoundingClientRect()
    return rect ? (rect.width * d.w) / 100 : 60
  }

  return (
    <>
      <div ref={layer} className="card-snow-layer" aria-hidden="true">
        <AnimatePresence>
          {drifts.map((d) => (
            <motion.div
              key={d.id}
              ref={(el) => {
                if (el) {
                  driftEls.current.set(d.id, el)
                  humpEls.current.set(
                    d.id,
                    Array.from(el.querySelectorAll<HTMLElement>('.snow-hump'))
                  )
                } else {
                  driftEls.current.delete(d.id)
                  humpEls.current.delete(d.id)
                }
              }}
              className="card-snow-drift"
              style={{

                left: `${d.x - d.w0 / 2}%`,
                width: `${d.w0}%`,
                top: `calc(var(--snow-lift) - ${d.hMax}px)`,
                height: d.hMax + 3
              }}

              drag="x"
              dragMomentum={false}
              dragSnapToOrigin
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 2 } }}
              exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.15 } }}
              onDragStart={() => {



                const rect = layer.current?.getBoundingClientRect()
                const box = driftEls.current.get(d.id)?.getBoundingClientRect()
                dragStart.current = rect && box ? { rect, box } : null
              }}
              onDrag={(_e, info) => {
                if (falling.current.has(d.id)) return
                const start = dragStart.current
                if (!start) return



                const left = start.box.left + info.offset.x
                const right = start.box.right + info.offset.x
                if (left < start.rect.left || right > start.rect.right) {
                  detach(
                    d.id,
                    right > start.rect.right ? start.rect.right : start.rect.left,
                    start.box.top + start.box.height / 2,
                    info.velocity.x,
                    info.velocity.y,
                    start.box.width
                  )
                }
              }}
              onDragEnd={(_e, info) => {
                dragStart.current = null
                if (falling.current.has(d.id)) return
                const pulled = Math.abs(info.offset.x) > ROLL_PULL
                const thrown = Math.abs(info.velocity.x) > THROW_SPEED
                if (!pulled && !thrown) return


                const el = driftEls.current.get(d.id)
                const box = el?.getBoundingClientRect()
                detach(
                  d.id,
                  box ? box.left + box.width / 2 : info.point.x,
                  box ? box.top + box.height / 2 : info.point.y,
                  info.velocity.x,
                  info.velocity.y,
                  box ? box.width : driftWidth(d)
                )
              }}
            >

              <span className="card-snow-humps" style={{ height: d.hMax }}>
                {d.layers.map((L, i) => (
                  <span
                    key={i}
                    className="snow-hump"
                    style={{
                      left: `${L.left}%`,
                      width: `${L.width}%`,
                      height: Math.max(3, d.hMax * L.h),

                      transform: 'scaleY(0.14)'
                    }}
                  />
                ))}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>


      {balls.length > 0 &&
        createPortal(
          <div className="card-snow-fall" aria-hidden="true">
            {balls.map((b) => (
              <span
                key={b.id}
                className="snow-ball"
                style={{ width: b.r * 2, height: b.r * 2 }}
                ref={(el) => {
                  if (el) ballEls.current.set(b.id, el)
                  else ballEls.current.delete(b.id)
                }}
              />
            ))}
          </div>,
          document.body
        )}
    </>
  )
}
