import { ExternalLink, Send } from 'lucide-react'
import { LINKS } from '@/lib/links'
import { sfx } from '@/lib/sound'

import { T } from '@/lib/t'
export function SocialLinks(): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <SocialCard
        title="Telegram"
        subtitle={T('Канал проекта и ранние сборки')}
        href={LINKS.telegram}
        gradient="linear-gradient(135deg, #2AABEE, #229ED9)"
        icon={<Send className="size-[17px]" />}
      />
    </div>
  )
}

function SocialCard({
  title,
  subtitle,
  href,
  gradient,
  icon
}: {
  title: string
  subtitle: string
  href: string
  gradient: string
  icon: React.ReactNode
}): JSX.Element {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onMouseEnter={() => sfx.hover()}
      onClick={(e) => {
        e.preventDefault()
        void window.aeterna?.shell.openExternal(href)
      }}
      className="card card-hover group flex items-center gap-3.5 rounded-[18px] p-4"
    >
      <span
        className="grid size-11 shrink-0 place-items-center rounded-full text-white"
        style={{ background: gradient }}
      >
        {icon}
      </span>
      <span className="min-w-0 grow">
        <span className="block truncate text-[15px] font-medium text-[var(--text)]">{title}</span>
        <span className="block truncate text-[12px] text-[var(--text-mute)]">{subtitle}</span>
      </span>
      <ExternalLink className="size-4 shrink-0 text-[var(--text-mute)] transition-colors group-hover:text-[var(--text-dim)]" />
    </a>
  )
}
