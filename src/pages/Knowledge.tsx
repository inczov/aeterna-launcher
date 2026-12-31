import { useMemo, useState } from 'react'
import { useT } from '@/lib/i18n'
import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, Box, ChevronDown, Download, Search, Users } from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/common/PageHeader'
import { Input } from '@/components/ui/Controls'
import { KNOWLEDGE, KNOWLEDGE_TAGS } from '@/data/knowledge'
import { useDebounced } from '@/lib/hooks'
import { sfx } from '@/lib/sound'
import { useStats, useModStats } from '@/store/stats'
import { formatCount, formatExact } from '@/lib/format'

import { T } from '@/lib/t'
export function Knowledge(): JSX.Element {
  const t = useT()
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState(T('Все'))
  const [open, setOpen] = useState<string | null>(KNOWLEDGE[0].id)
  const debounced = useDebounced(query)

  const list = useMemo(() => {
    const q = debounced.trim().toLowerCase()
    return KNOWLEDGE.filter(
      (a) =>
        (tag === T('Все') || a.tag === tag) &&
        (!q || a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q))
    )
  }, [debounced, tag])

  return (
    <div className="h-full overflow-y-auto p-5">
      <PageHeader
        title={t('page.knowledge.title')}
        subtitle={t('page.knowledge.subtitle')}
      />

      <div className="mb-4 flex items-center gap-3">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={T('Поиск по статьям…')}
          icon={<Search className="size-4" />}
          className="max-w-[360px]"
        />
        <div className="flex flex-wrap gap-1.5">
          {KNOWLEDGE_TAGS.map((t) => (
            <button
              key={t}
              type="button"
              onMouseEnter={() => sfx.hover()}
              onClick={() => {
                sfx.click()
                setTag(t)
              }}
              className={
                tag === t
                  ? 'rounded-[10px] bg-white/10 px-3 py-1.5 text-[12.5px] font-medium text-[var(--text)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)]'
                  : 'rounded-[10px] px-3 py-1.5 text-[12.5px] font-medium text-[var(--text-dim)] transition-colors hover:bg-white/6 hover:text-[var(--text)]'
              }
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <LiveFacts />

      {list.length === 0 ? (
        <EmptyState
          icon={<Search className="size-6" />}
          title={T('Статьи не найдены')}
          description={T('Попробуй другой запрос или выбери другую категорию.')}
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {list.map((article, i) => {
            const expanded = open === article.id
            return (
              <motion.div
                key={article.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: Math.min(i, 8) * 0.03, duration: 0.3 }}
                className="card card-hover overflow-hidden"
              >
                <button
                  type="button"
                  onMouseEnter={() => sfx.hover()}
                  onClick={() => {
                    sfx.click()
                    setOpen(expanded ? null : article.id)
                  }}
                  className="flex w-full items-center gap-3.5 p-4 text-left"
                >
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-[10px] text-[var(--accent-2)]"
                    style={{ background: 'rgba(var(--accent-rgb),0.12)' }}
                  >
                    <BookOpen className="size-4" />
                  </span>
                  <span className="min-w-0 grow">
                    <span className="block text-[14px] font-medium text-[var(--text)]">{article.title}</span>
                    <span className="mt-0.5 block text-[11.5px] text-[var(--text-mute)]">{article.tag}</span>
                  </span>
                  <motion.span
                    animate={{ rotate: expanded ? 180 : 0 }}
                    transition={{ duration: 0.22 }}
                    className="shrink-0 text-[var(--text-mute)]"
                  >
                    <ChevronDown className="size-4" />
                  </motion.span>
                </button>

                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="selectable px-4 pb-4 pl-[62px] text-[12.5px] leading-relaxed text-[var(--text-dim)]">
                        {article.body}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}

const POPULAR_SLUGS = ['sodium', 'lithium', 'iris', 'create', 'fabric-api']

function LiveFacts(): JSX.Element | null {
  const modpacks = useStats((s) => s.modpacks)
  const projectStats = useModStats(POPULAR_SLUGS)

  if (!modpacks.length) return null

  const totalDownloads = modpacks.reduce((sum, b) => sum + (b.downloads ?? 0), 0)
  const top = modpacks[0]
  const modDownloads = POPULAR_SLUGS.reduce(
    (sum, slug) => sum + (projectStats[slug]?.downloads ?? 0),
    0
  )

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Fact
        icon={<Download className="size-4" />}
        label={T('Скачиваний в каталоге')}
        value={formatCount(totalDownloads)}
        hint={formatExact(totalDownloads)}
      />
      <Fact
        icon={<Users className="size-4" />}
        label={T('Самая популярная сборка')}
        value={top ? formatCount(top.downloads) : '-'}
        hint={top ? top.name : undefined}
      />
      <Fact
        icon={<Box className="size-4" />}
        label={T('Скачиваний у популярных модов')}
        value={formatCount(modDownloads)}
        hint={formatExact(modDownloads)}
      />
    </div>
  )
}

function Fact({
  icon,
  label,
  value,
  hint
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint?: string
}): JSX.Element {
  return (
    <div className="card flex items-center gap-3 px-4 py-3" title={hint}>
      <span
        className="grid size-9 shrink-0 place-items-center rounded-[10px] text-[var(--accent-2)]"
        style={{ background: 'rgba(var(--accent-rgb),0.12)' }}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <div className="truncate text-[11.5px] text-[var(--text-mute)]">{label}</div>
        <div className="text-[16px] font-medium tabular-nums tracking-[-0.02em] text-[var(--text)]">
          {value}
        </div>
      </div>
    </div>
  )
}