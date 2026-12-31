import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import {
  CrouchAnimation,
  FlyingAnimation,
  HitAnimation,
  IdleAnimation,
  RunningAnimation,
  SkinViewer,
  SwimAnimation,
  WaveAnimation,
  WalkingAnimation,
  type PlayerAnimation
} from 'skinview3d'

import { T } from '@/lib/t'
export type SkinAnim =
  | 'idle'
  | 'walk'
  | 'run'
  | 'fly'
  | 'swing'
  | 'sneak'
  | 'punch'
  | 'swim'
  | 'none'

function makeAnim(anim: SkinAnim): PlayerAnimation | null {
  switch (anim) {
    case 'idle': {
      const a = new IdleAnimation()
      a.speed = 0.65
      return a
    }
    case 'walk': {
      const a = new WalkingAnimation()
      a.speed = 0.85
      return a
    }
    case 'run': {
      const a = new RunningAnimation()
      a.speed = 0.9
      return a
    }
    case 'fly': {
      const a = new FlyingAnimation()
      a.speed = 0.75
      return a
    }
    case 'swing': {
      const a = new WaveAnimation('right')
      a.speed = 0.8
      return a
    }
    case 'sneak': {
      const a = new CrouchAnimation()
      a.speed = 0.65
      a.showProgress = true
      return a
    }
    case 'punch': {
      const a = new HitAnimation()
      a.speed = 0.75
      return a
    }
    case 'swim': {
      const a = new SwimAnimation()
      a.speed = 0.75
      return a
    }
    default:
      return null
  }
}

export function SkinPreview({
  skinUrl,
  capeUrl = null,
  anim = 'idle',
  base = true,
  second = true,
  capeVisible = true,
  autoRotate = true,
  height = 340,
  fill = false,
  className
}: {

  skinUrl?: string | null

  capeUrl?: string | null

  anim?: SkinAnim

  base?: boolean

  second?: boolean

  capeVisible?: boolean

  autoRotate?: boolean

  height?: number

  fill?: boolean
  className?: string
}): JSX.Element {
  const holderRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const viewerRef = useRef<SkinViewer | null>(null)
  const [failed, setFailed] = useState(false)

  const sizeTo = (): void => {
    const holder = holderRef.current
    const viewer = viewerRef.current
    if (!holder || !viewer) return

    const w = holder.clientWidth
    const h = holder.clientHeight
    if (w > 0 && h > 0) {
      viewer.setSize(Math.round(w), Math.round(h))

      viewer.zoom = Math.max(0.45, Math.min(0.95, Math.min(w / 390, h / 460)))
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const holder = holderRef.current
    if (!canvas || !holder) return

    const viewer = new SkinViewer({
      canvas,
      width: 320,
      height,
      zoom: 0.9,
      enableControls: true
    })

    viewer.playerWrapper.rotation.y = -0.35
    viewerRef.current = viewer
    sizeTo()

    const observer = new ResizeObserver(() => sizeTo())
    observer.observe(holder)
    return () => {
      observer.disconnect()
      viewer.dispose()
      viewerRef.current = null
    }
  }, [])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    setFailed(false)
    if (!skinUrl) {
      viewer.loadSkin(null)
      return
    }
    viewer.loadSkin(skinUrl).catch(() => setFailed(true))
  }, [skinUrl])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    if (!capeUrl) {
      viewer.loadCape(null)
      viewer.playerObject.cape.visible = false
      return
    }
    viewer
      .loadCape(capeUrl, { backEquipment: 'cape' })
      .then(() => {
        viewer.playerObject.cape.visible = capeVisible
      })
      .catch(() => {
        viewer.playerObject.cape.visible = false
      })
  }, [capeUrl, capeVisible])

  useEffect(() => {
    const viewer = viewerRef.current
    if (viewer) viewer.animation = makeAnim(anim)
  }, [anim])

  useEffect(() => {
    const viewer = viewerRef.current
    if (viewer) viewer.autoRotate = autoRotate
  }, [autoRotate])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    viewer.playerObject.skin.setInnerLayerVisible(base)
    viewer.playerObject.skin.setOuterLayerVisible(second)
    viewer.playerObject.cape.visible = Boolean(capeUrl) && capeVisible
  }, [base, second, capeUrl, capeVisible, skinUrl])

  return (
    <div
      ref={holderRef}
      className={clsx('w-full select-none', fill ? 'absolute inset-0' : 'relative', className)}
      style={fill ? undefined : { height }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab active:cursor-grabbing"
      />
      {!skinUrl && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-[12.5px] text-[var(--text-dim)]">{T('Скин не указан')}</div>
      )}
      {skinUrl && failed && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-[12.5px] text-[var(--text-dim)]">{T('Скин не загрузился')}</div>
      )}
    </div>
  )
}
