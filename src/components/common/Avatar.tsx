import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { accountsApi } from '@/lib/api'

export function Avatar({
  name,
  size = 34,
  ring = false,
  skinUrl,
  skinId,
  className
}: {
  name: string
  size?: number
  ring?: boolean

  skinUrl?: string

  skinId?: string
  className?: string
}): JSX.Element {
  const letter = name.trim().charAt(0).toUpperCase() || '?'
  const [broken, setBroken] = useState(false)
  const [fetched, setFetched] = useState<string | undefined>(skinUrl)

  useEffect(() => {
    setFetched(skinUrl)
    setBroken(false)
    if (skinUrl || !skinId) return
    let alive = true
    void accountsApi.skinUrl(skinId).then((url) => {
      if (alive && url) setFetched(url)
    })
    return () => {
      alive = false
    }
  }, [skinUrl, skinId])

  const url = fetched
  const hasSkin = Boolean(url) && !broken

  return (
    <div
      className={clsx(
        'relative shrink-0 overflow-hidden',

        hasSkin ? 'rounded-none' : 'rounded-[10px]',
        className
      )}
      style={{
        width: size,
        height: size,
        background: hasSkin ? '#000000' : 'rgba(255,255,255,0.08)',
        boxShadow: hasSkin
          ? ring
            ? '0 0 0 2px rgba(255,255,255,0.14), 0 4px 14px rgba(0,0,0,0.45)'
            : 'inset 0 0 0 1px rgba(255,255,255,0.10), 0 4px 12px rgba(0,0,0,0.35)'
          : ring
            ? '0 0 0 1px rgba(255,255,255,0.2)'
            : 'inset 0 0 0 1px rgba(255,255,255,0.14)'
      }}
    >
      {hasSkin && (
        <>

          <img
            src={url}
            alt=""
            draggable={false}
            onError={() => setBroken(true)}
            className="absolute left-[-100%] top-[-100%] h-[800%] w-[800%] max-w-none select-none"
            style={{ imageRendering: 'pixelated' }}
          />

          <img
            src={url}
            alt=""
            draggable={false}
            aria-hidden
            className="absolute left-[-500%] top-[-100%] h-[800%] w-[800%] max-w-none select-none"
            style={{ imageRendering: 'pixelated' }}
          />
        </>
      )}

      {!hasSkin && (
        <span
          className="absolute inset-0 grid place-items-center font-medium text-[var(--text-dim)]"
          style={{ fontSize: size * 0.44 }}
        >
          {letter}
        </span>
      )}

      {hasSkin && (

        <span
          className="absolute inset-0 pointer-events-none"
          style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.10)' }}
        />
      )}
    </div>
  )
}

export function StatusDot({
  tone = 'success',
  className
}: {
  tone?: 'success' | 'warn' | 'danger' | 'idle'
  className?: string
}): JSX.Element {
  const color = {
    success: 'var(--success)',
    warn: 'var(--warn)',
    danger: 'var(--danger)',
    idle: 'var(--text-mute)'
  }[tone]

  return (
    <span
      className={clsx('absolute bottom-[-2px] right-[-2px] size-2.5 rounded-full', className)}
      style={{
        background: color,
        boxShadow: '0 0 0 2px #000000, 0 0 8px -1px currentColor'
      }}
    />
  )
}
