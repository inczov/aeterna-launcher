import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { CalendarDays, ExternalLink, Github, LoaderCircle, Newspaper, X } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { sfx } from '@/lib/sound'
import { markdownToText } from '@/lib/markdown'
import { useT, useLanguage, type Language } from '@/lib/i18n'

const RELEASES_URL = 'https://api.github.com/repos/inczov/aeterna-launcher/releases?per_page=12'

type GitHubRelease = {
  id: number
  name: string | null
  tag_name: string
  body: string | null
  html_url: string
  published_at: string | null
  prerelease: boolean
  draft: boolean
}

function formatDate(value: string | null, lang: Language, noDate: string): string {
  if (!value) return noDate
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return noDate
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'ru-RU', {
    day: 'numeric', month: 'short', year: 'numeric'
  }).format(date)
}

export function ReleaseNews(): JSX.Element {
  const t = useT()
  const lang = useLanguage()
  const [releases, setReleases] = useState<GitHubRelease[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [selected, setSelected] = useState<GitHubRelease | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch(RELEASES_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal
    })
      .then((response) => {
        if (!response.ok) throw new Error(`GitHub API: ${response.status}`)
        return response.json() as Promise<GitHubRelease[]>
      })
      .then((data) => setReleases(data.filter((release) => !release.draft)))
      .catch((cause: unknown) => {
        if (!(cause instanceof DOMException && cause.name === 'AbortError')) setError(true)
      })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [])

  const openRelease = (release: GitHubRelease): void => {
    sfx.click()
    setSelected(release)
  }

  return (
    <>
      <section className="panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px]">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--divider)] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-[10px] bg-white/[0.06] text-[var(--text-dim)]">
              <Newspaper className="size-4" />
            </span>
            <div>
              <div className="text-[13.5px] font-semibold text-[var(--text)]">{t('news.title')}</div>
              <div className="text-[11px] text-[var(--text-mute)]">{t('news.subtitle')}</div>
            </div>
          </div>
          <a
            href="https://github.com/inczov/aeterna-launcher/releases"
            target="_blank"
            rel="noreferrer"
            onClick={(event) => {
              event.preventDefault()
              void window.aeterna?.shell.openExternal('https://github.com/inczov/aeterna-launcher/releases')
            }}
            className="rounded-full p-2 text-[var(--text-mute)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text)]"
            title={t('news.all')}
          >
            <Github className="size-4" />
          </a>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="flex h-full min-h-32 items-center justify-center gap-2 text-[12px] text-[var(--text-mute)]">
              <LoaderCircle className="size-4 animate-spin" /> {t('news.loading')}
            </div>
          ) : error ? (
            <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 text-center">
              <Github className="size-5 text-[var(--text-mute)]" />
              <p className="text-[12px] text-[var(--text-dim)]">{t('news.error')}</p>
              <button
                type="button"
                className="text-[11px] text-[var(--accent)] hover:underline"
                onClick={() => void window.aeterna?.shell.openExternal('https://github.com/inczov/aeterna-launcher/releases')}
              >
                {t('news.openList')}
              </button>
            </div>
          ) : releases.length === 0 ? (
            <div className="flex h-full min-h-32 items-center justify-center text-[12px] text-[var(--text-mute)]">
              {t('news.empty')}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {releases.map((release, index) => {
                const summary = markdownToText(release.body ?? '').split('\n').filter(Boolean).slice(0, 2).join(' ')
                return (
                  <motion.button
                    key={release.id}
                    type="button"
                    initial={{ opacity: 0, y: 7 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index * 0.035, 0.25) }}
                    onMouseEnter={() => sfx.hover()}
                    onClick={() => openRelease(release)}
                    className="group w-full rounded-[13px] border border-transparent px-3 py-3 text-left transition-colors hover:border-[var(--stroke)] hover:bg-white/[0.045]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="size-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                      <span className="min-w-0 grow truncate text-[13px] font-medium text-[var(--text)]">{release.name || release.tag_name}</span>
                      <span className="shrink-0 rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] text-[var(--text-dim)]">
                        {release.prerelease ? 'preview' : 'stable'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 pl-3.5 text-[10.5px] text-[var(--text-mute)]">
                      <CalendarDays className="size-3" /> {formatDate(release.published_at, lang, t('news.noDate'))}
                    </div>
                    {summary && <p className="mt-2 line-clamp-2 pl-3.5 text-[11.5px] leading-relaxed text-[var(--text-dim)]">{summary}</p>}
                  </motion.button>
                )
              })}
            </div>
          )}
        </div>
      </section>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} width={880}>
        <div className="flex max-h-[82vh] flex-col">
          <div className="flex shrink-0 items-center justify-between border-b border-[var(--divider)] px-6 pb-4">
            <div className="flex items-center gap-2.5">
              <Github className="size-5 text-[var(--text-dim)]" />
              <div className="text-[16px] font-semibold text-[var(--text)]">{t('news.changelog')}</div>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--text-mute)] transition-colors hover:bg-white/[0.08] hover:text-[var(--text)]" aria-label={t('news.close')}>
              <X className="size-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <div className="relative space-y-7 before:absolute before:bottom-2 before:left-[6px] before:top-2 before:w-px before:bg-[var(--divider)]">
              {releases.map((release) => (
                <article key={release.id} className="relative pl-7">
                  <span className="absolute left-0 top-[7px] size-[13px] rounded-full border-[3px] border-[var(--panel)] bg-[var(--accent)] shadow-[0_0_0_1px_var(--divider)]" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] text-[var(--text-mute)]">{formatDate(release.published_at, lang, t('news.noDate'))}</span>
                    <span className="rounded-full bg-white/[0.09] px-2.5 py-1 text-[11px] font-medium text-[var(--text)]">
                      {release.tag_name} · {release.prerelease ? 'preview' : 'stable'}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[14px] font-semibold text-[var(--text)]">{release.name || release.tag_name}</h3>
                  {release.body?.trim() ? (
                    <div className="mt-2 space-y-1.5">
                      {markdownToText(release.body).split('\n').map((line, index) => {
                        const value = line.trim()
                        if (!value) return null
                        const bullet = value.startsWith('• ')
                        return (
                          <div key={index} className="flex gap-2.5 text-[12.5px] leading-[1.7] text-[var(--text-dim)]">
                            {bullet && <span className="text-[var(--text-mute)]">•</span>}
                            <span>{bullet ? value.slice(2) : value}</span>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="mt-2 text-[12px] text-[var(--text-mute)]">{t('news.noDescription')}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => void window.aeterna?.shell.openExternal(release.html_url)}
                    className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-mute)] transition-colors hover:text-[var(--text)]"
                  >
                    {t('news.open')} <ExternalLink className="size-3" />
                  </button>
                </article>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </>
  )
}
