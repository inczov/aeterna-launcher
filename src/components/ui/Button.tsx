import type { ComponentProps, ReactNode } from 'react'
import { motion } from 'framer-motion'
import clsx from 'clsx'
import { sfx } from '@/lib/sound'
import { useSettings } from '@/store/settings'

type Variant = 'primary' | 'soft' | 'ghost' | 'outline' | 'danger'
type Size = 'sm' | 'md' | 'lg'

interface Props extends Omit<ComponentProps<typeof motion.button>, 'children'> {
  variant?: Variant
  size?: Size
  icon?: ReactNode
  iconRight?: ReactNode
  loading?: boolean
  full?: boolean
  children?: ReactNode
}

const styles: Record<Variant, string> = {
  primary: 'btn-primary',
  soft: 'btn-soft',
  outline: 'btn-outline',
  ghost: 'btn-ghost',
  danger: 'btn-danger'
}

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3.5 text-xs rounded-full gap-1.5',
  md: 'h-10 px-5 text-[13.5px] rounded-full gap-2',
  lg: 'h-12 px-7 text-[15px] rounded-full gap-2.5'
}

export function Button({
  variant = 'soft',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  full = false,
  children,
  className,
  onMouseEnter,
  onClick,
  disabled,
  style,
  ...rest
}: Props): JSX.Element {
  const anim = useSettings((s) => s.animations)

  return (
    <motion.button
      type="button"
      data-no-global-motion
      className={clsx(
        'relative inline-flex items-center justify-center font-medium whitespace-nowrap',
        styles[variant],
        sizes[size],
        full && 'w-full',
        disabled && 'pointer-events-none opacity-45',
        className
      )}
      style={style}
      whileHover={disabled || !anim ? undefined : { scale: 1.025, y: -1 }}
      whileTap={disabled ? undefined : anim ? { scale: 0.96 } : undefined}
      transition={{ type: 'spring', stiffness: 440, damping: 30 }}
      onMouseEnter={(e) => {
        if (!disabled) sfx.hover()
        onMouseEnter?.(e)
      }}
      onClick={(e) => {
        if (disabled) return
        sfx.click()
        onClick?.(e)
      }}
      disabled={disabled}
      {...rest}
    >
      {loading ? (
        <motion.span
          className="size-3.5 rounded-full border-[1.6px] border-current border-t-transparent"
          animate={anim ? { rotate: 360 } : undefined}
          transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
        />
      ) : (
        icon
      )}
      {children}
      {iconRight}
    </motion.button>
  )
}

export function IconButton({
  label,
  active = false,
  tone = 'default',
  className,
  children,
  onClick,
  ...rest
}: Omit<Props, 'children' | 'icon'> & {
  label: string
  active?: boolean
  tone?: 'default' | 'danger'
  children: ReactNode
}): JSX.Element {
  return (
    <motion.button
      type="button"
      data-no-global-motion
      title={label}
      aria-label={label}
      className={clsx(
        'relative grid place-items-center size-9 rounded-full transition-colors',
        tone === 'danger'
          ? 'text-[var(--danger)] hover:bg-[rgba(var(--danger-rgb),0.16)]'
          : active
            ? 'text-[var(--text)] bg-white/10'
            : 'text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/8',
        className
      )}
      whileHover={{ scale: 1.08, y: -1 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 440, damping: 30 }}
      onMouseEnter={() => sfx.hover()}
      onClick={(e) => {
        sfx.click()
        onClick?.(e)
      }}
      {...rest}
    >
      {children}
      {active && (
        <motion.span
          layoutId="iconbtn-active"
          className="absolute inset-0 rounded-[10px] -z-10 bg-white/10"
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        />
      )}
    </motion.button>
  )
}