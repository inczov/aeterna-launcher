import type { ReactNode } from 'react'

export function PageHeader({
  title,
  subtitle,
  actions
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}): JSX.Element {
  return (
    <header className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-3">
      <div className="grow basis-[220px]">
        <h1 className="h1">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-[var(--text-dim)]">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5">{actions}</div>
      )}
    </header>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}): JSX.Element {
  return (
    <div className="panel flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="grid size-14 place-items-center rounded-[12px] bg-[var(--panel-strong)] text-[var(--text-mute)]">
        {icon}
      </div>
      <div className="text-[15px] font-medium text-[var(--text)]">{title}</div>
      <p className="max-w-[42ch] text-[13px] leading-relaxed text-[var(--text-dim)]">
        {description}
      </p>
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  )
}