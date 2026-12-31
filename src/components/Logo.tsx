interface Props {
  size?: number
  animated?: boolean
  className?: string
}

const MARK_PATH =
  'M320 111 L409 301 L509 507 L376 386 L420 385 L396 360 L320 202 ' +
  'L243 360 L219 385 L263 387 L130 507 L238 286 L319 112 Z'

const SPARK_PATH =
  'M320 301 L325 327 L334 348 L344 358 L361 365 L348 370 L335 381 ' +
  'L324 406 L320 429 L316 408 L307 385 L303 379 L296 373 L278 365 ' +
  'L284 364 L294 359 L304 350 L312 335 L318 315 L320 302 Z'

const MARK_TRANSFORM = 'translate(12 10) scale(0.105) translate(-130 -111)'

const MARK_VIEWBOX = '119 109 400 400'

export function Logo({ size = 34, animated = true, className }: Props): JSX.Element {
  void animated

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      aria-hidden
    >
      <defs>
        <linearGradient id="aetTileFlat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1a1a1a" />
          <stop offset="55%" stopColor="#0b0b0b" />
          <stop offset="100%" stopColor="#000000" />
        </linearGradient>
      </defs>

      <rect width="64" height="64" rx="14" fill="url(#aetTileFlat)" />
      <rect
        x="0.5"
        y="0.5"
        width="63"
        height="63"
        rx="13.8"
        fill="none"
        stroke="rgba(255,255,255,0.10)"
      />

      <g transform={MARK_TRANSFORM}>
        <path d={MARK_PATH} fill="#ffffff" />
        <path d={SPARK_PATH} fill="#ffffff" />
      </g>
    </svg>
  )
}

export function Spark({ size = 10, className }: { size?: number; className?: string }): JSX.Element {
  return (
    <svg
      viewBox="270 295 100 140"
      width={size}
      height={size * 1.4}
      className={className}
      fill="#ffffff"
      aria-hidden
    >
      <path d={SPARK_PATH} />
    </svg>
  )
}

export function LogoMark({
  size = 96,
  className
}: {
  size?: number
  className?: string
}): JSX.Element {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      width={size}
      height={size}
      className={className}
      aria-hidden
    >
      <path d={MARK_PATH} fill="#ffffff" />
      <path d={SPARK_PATH} fill="#ffffff" />
    </svg>
  )
}

export function Wordmark({ size = 17 }: { size?: number }): JSX.Element {
  return (
    <span
      className="font-medium text-[var(--text)]"
      style={{ fontSize: size, letterSpacing: 0 }}
    >
      Aeterna
    </span>
  )
}
