import { useEffect, useMemo, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { Check, ChevronDown } from 'lucide-react'
import clsx from 'clsx'
import { sfx } from '@/lib/sound'
import { Popover } from '@/components/ui/Popover'

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label?: string
  disabled?: boolean
}): JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={clsx(
        'relative h-[31px] w-[51px] shrink-0 rounded-full',
        disabled && 'pointer-events-none opacity-40'
      )}
      onMouseEnter={() => sfx.hover()}
      onClick={() => {
        sfx.toggle(!checked)
        onChange(!checked)
      }}
    >

      <motion.span
        className="absolute inset-0 rounded-full"
        initial={false}
        animate={{ backgroundColor: checked ? '#ffffff' : 'rgba(255,255,255,0.16)' }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        style={{ boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.18)' }}
      />

      <motion.span
        className="absolute top-[2px] left-[2px] size-[27px] rounded-full"
        initial={false}
        animate={{ x: checked ? 20 : 0, backgroundColor: checked ? '#000000' : '#ffffff' }}
        whileTap={{ scaleX: 1.12 }}
        transition={{ type: 'spring', stiffness: 500, damping: 34, mass: 0.7 }}
        style={{ boxShadow: '0 2px 5px rgba(0,0,0,0.3), 0 1px 2px rgba(0,0,0,0.16)' }}
      />
    </button>
  )
}

export function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  format,
  className
}: {
  value: number
  min?: number
  max?: number
  step?: number
  onChange: (v: number) => void
  format?: (v: number) => string
  className?: string
}): JSX.Element {
  const pct = ((value - min) / (max - min)) * 100
  const [dragging, setDragging] = useState(false)
  const target = useMotionValue(pct)
  const position = useSpring(target, { stiffness: 900, damping: 50 })
  const width = useTransform(position, (v) => `${v}%`)
  const left = useTransform(position, (v) => `${v}%`)
  const stretch = useTransform(position, (v) => 1 + Math.min(Math.abs(v - pct) / 140, 0.35))

  useEffect(() => {
    target.set(pct)
  }, [pct, target])

  const ticks = useMemo(() => {
    const steps = Math.max(1, Math.round((max - min) / step))
    const values = Array.from({ length: 4 }, (_, i) =>
      Number((min + Math.floor((steps * i) / 4) * step).toFixed(2))
    )
    values.push(Number((min + steps * step).toFixed(2)))
    return [...new Set(values)]
  }, [min, max, step])

  return (
    <div className={clsx('flex items-center gap-4', className)}>
      <div className="relative flex-1">
        <div className="relative h-6">
          <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className="h-full rounded-full"
              style={{ background: 'rgba(var(--accent-rgb), 0.7)', width }}
            />
          </div>
          <motion.div
            className="pointer-events-none absolute top-1/2 z-10 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-transparent"
            style={{
              left,
              scaleX: stretch,
              boxShadow: `0 0 0 4px rgba(var(--accent-rgb), 0.16), 0 2px 8px rgba(0,0,0,0.55)`
            }}
          />
          <AnimatePresence>
            {dragging && (
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.7 }}
                animate={{ opacity: 1, y: -14, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.7 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                className="pointer-events-none absolute top-0 z-20 -translate-x-1/2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-black"
                style={{ left }}
              >
                {format ? format(value) : value}
              </motion.div>
            )}
          </AnimatePresence>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            onPointerDown={() => setDragging(true)}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
            onBlur={() => setDragging(false)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={format ? format(value) : undefined}
          />
        </div>

        <div className="mt-1 flex justify-between px-1 text-[10px] tabular-nums text-[var(--text-mute)]">
          {ticks.map((tick) => (
            <span key={tick}>{format ? format(tick) : tick}</span>
          ))}
        </div>
      </div>
      {format && (
        <div className="min-w-[64px] rounded-[10px] bg-white/6 px-2.5 py-1 text-center text-[12.5px] tabular-nums text-[var(--text-dim)]">
          {format(value)}
        </div>
      )}
    </div>
  )
}



export function Segmented<T extends string>({
  value,
  options,
  onChange,
  layoutId = 'segmented',
  className
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
  layoutId?: string
  className?: string
}): JSX.Element {
  return (
    <div
      data-no-global-motion
      role="tablist"
      className={clsx(
        'relative isolate inline-flex min-w-0 items-center gap-0.5 rounded-[13px] bg-white/5 p-1',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onMouseEnter={() => sfx.hover()}
            onClick={() => {
              if (active) return
              sfx.click()
              onChange(opt.value)
            }}
            className={clsx(
              'relative isolate shrink-0 rounded-[10px] px-3.5 py-1.5 text-[12.5px] font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60',
              active ? 'text-[var(--text)]' : 'text-[var(--text-dim)] hover:text-[var(--text)]'
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                aria-hidden="true"
                className="absolute inset-0 -z-10 rounded-[10px] bg-white/11 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
                transition={{ type: 'spring', stiffness: 560, damping: 38, mass: 0.72 }}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}



export function Input({
  className,
  icon,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode }): JSX.Element {
  return (
    <div
      className={clsx(
        'group flex h-10 items-center gap-2.5 rounded-[12px] bg-white/5 px-3.5 transition-colors',
        'focus-within:bg-white/8 focus-within:shadow-[0_0_0_1px_rgba(var(--accent-rgb),0.5)]',
        className
      )}
    >
      {icon && <span className="text-[var(--text-mute)] transition-colors group-focus-within:text-[var(--text)]">{icon}</span>}
      <input
        className="w-full bg-transparent text-[13.5px] text-[var(--text)] placeholder:text-[var(--text-mute)] outline-none"
        {...rest}
      />
    </div>
  )
}




export function Select({
  value,
  onChange,
  options,
  className
}: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  className?: string
}): JSX.Element {
  const current = options.find((o) => o.value === value)

  return (
    <Popover
      width={280}
      side="down"
      align="left"
      className="p-1"
      trigger={({ toggle }) => (
        <button
          type="button"
          onMouseEnter={() => sfx.hover()}
          onClick={() => {
            sfx.click()
            toggle()
          }}
          className={clsx(
            'flex h-10 w-full items-center gap-2 rounded-[12px] bg-white/5 px-3.5 text-left text-[13.5px] text-[var(--text)] outline-none transition-colors hover:bg-white/8 focus:shadow-[0_0_0_1px_rgba(var(--accent-rgb),0.5)]',
            className
          )}
        >
          <span className="grow truncate">{current?.label ?? value}</span>
          <ChevronDown className="size-4 shrink-0 text-[var(--text-mute)]" />
        </button>
      )}
    >
      {(close) => (
        <div className="max-h-[260px] overflow-y-auto">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              onMouseEnter={() => sfx.hover()}
              onClick={() => {
                sfx.click()
                onChange(o.value)
                close()
              }}
              className={clsx(
                'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[13px] transition-colors',
                o.value === value
                  ? 'bg-white/10 font-medium text-[var(--text)]'
                  : 'text-[var(--text-dim)] hover:bg-white/8'
              )}
            >
              <span className="grow truncate">{o.label}</span>
              {o.value === value && <Check className="size-3.5 shrink-0 text-[var(--accent-2)]" />}
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}



export function Row({
  title,
  description,
  children,
  className
}: {
  title: string
  description?: string
  children: ReactNode
  className?: string
}): JSX.Element {
  return (
    <div
      className={clsx(
        'flex items-center gap-6 px-5 py-4 transition-colors hover:bg-white/[0.02]',
        className
      )}
    >
      <div className="grow">
        <div className="text-[13.5px] font-medium text-[var(--text)]">{title}</div>
        {description && (
          <div className="mt-0.5 max-w-[62ch] text-[12px] leading-relaxed text-[var(--text-mute)]">
            {description}
          </div>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
