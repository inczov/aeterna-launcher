import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import clsx from 'clsx'
import { CalendarDays, CloudDownload, ExternalLink, Github, LoaderCircle, Newspaper, RotateCw, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { sfx } from '@/lib/sound'
import { markdownToText } from '@/lib/markdown'
import { useT, useLanguage, type Language } from '@/lib/i18n'
import { useUpdates } from '@/store/updates'
import { APP_VERSION } from '@/lib/version'
import { T } from '@/lib/t'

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
  const info = useUpdates((s) => s.info)
  const downloading = useUpdates((s) => s.downloading)
  const installing = useUpdates((s) => s.installing)
  const downloaded = useUpdates((s) => s.downloaded)
  const percent = useUpdates((s) => s.percent)
  const download = useUpdates((s) => s.download)
  const install = useUpdates((s) => s.install)
  const currentTag = `v${APP_VERSION}`
  const updateTag = info ? `v${info.version}` : null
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
                const isUpdate = Boolean(updateTag) && release.tag_name === updateTag
                const isCurrent = release.tag_name === currentTag
                return (
                  <motion.div
                    key={release.id}
                    initial={{ opacity: 0, y: 7 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index * 0.035, 0.25) }}
                    className={clsx(
                      'group rounded-[13px] border px-3 py-3 transition-colors',
                      isUpdate
                        ? 'border-[rgba(var(--accent-rgb),0.6)] bg-[rgba(var(--accent-rgb),0.1)] shadow-[0_0_24px_rgba(var(--accent-rgb),0.12)]'
                        : 'border-transparent hover:border-[var(--stroke)] hover:bg-white/[0.045]'
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span className={clsx('size-1.5 shrink-0 rounded-full', isUpdate ? 'bg-[rgba(var(--accent-rgb),0.95)] shadow-[0_0_8px_rgba(var(--accent-rgb),0.8)]' : 'bg-[var(--accent)]')} />
                      <button type="button" onMouseEnter={() => sfx.hover()} onClick={() => openRelease(release)} className="min-w-0 grow truncate text-left text-[13px] font-medium text-[var(--text)]">
                        {release.name || release.tag_name}
                      </button>
                      {isUpdate ? (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-[rgba(var(--accent-rgb),0.25)] px-2 py-0.5 text-[10px] font-medium text-[var(--text)]">
                          <Sparkles className="size-2.5" /> {t('news.updateReady')}
                        </span>
                      ) : isCurrent ? (
                        <span className="shrink-0 rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] text-[var(--text-dim)]">stable</span>
                      ) : release.prerelease ? (
                        <span className="shrink-0 rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] text-[var(--text-dim)]">preview</span>
                      ) : null}
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 pl-3.5 text-[10.5px] text-[var(--text-mute)]">
                      <CalendarDays className="size-3" /> {formatDate(release.published_at, lang, t('news.noDate'))}
                    </div>
                    {summary && <p className="mt-2 line-clamp-2 pl-3.5 text-[11.5px] leading-relaxed text-[var(--text-dim)]">{summary}</p>}
                    {isUpdate && (
                      <div className="mt-2.5 pl-3.5">
                        <UpdateAction
                          downloading={downloading}
                          installing={installing}
                          downloaded={downloaded}
                          percent={percent}
                          onDownload={() => void download()}
                          onInstall={() => void install()}
                          onDetails={() => openRelease(release)}
                        />
                      </div>
                    )}
                  </motion.div>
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
                    <span className={clsx(
                      'rounded-full px-2.5 py-1 text-[11px] font-medium',
                      release.tag_name === updateTag
                        ? 'bg-[rgba(var(--accent-rgb),0.25)] text-[var(--text)]'
                        : 'bg-white/[0.09] text-[var(--text)]'
                    )}>
                      {release.tag_name}
                      {release.tag_name === updateTag
                        ? ` · ${t('news.updateReady')}`
                        : release.tag_name === currentTag
                          ? ' · stable'
                          : release.prerelease ? ' · preview' : ''}
                    </span>
                    {release.tag_name === updateTag && (
                      <UpdateAction
                        downloading={downloading}
                        installing={installing}
                        downloaded={downloaded}
                        percent={percent}
                        onDownload={() => void download()}
                        onInstall={() => void install()}
                      />
                    )}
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

function UpdateAction({
  downloading,
  installing,
  downloaded,
  percent,
  onDownload,
  onInstall,
  onDetails
}: {
  downloading: boolean
  installing: boolean
  downloaded: boolean
  percent: number
  onDownload: () => void
  onInstall: () => void
  onDetails?: () => void
}): JSX.Element {
  if (installing) {
    return (
      <div className="flex w-full max-w-[220px] items-center gap-2 text-[11px] text-[var(--text-dim)]">
        <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
        <span>{T('Устанавливаем обновление…')}</span>
      </div>
    )
  }
  if (downloading) {
    return (
      <div className="flex w-full max-w-[220px] items-center gap-2 text-[11px] text-[var(--text-dim)]">
        <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
        <div className="h-1.5 grow overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-[rgba(var(--accent-rgb),0.8)]" style={{ width: `${percent}%` }} />
        </div>
        <span className="tabular-nums">{percent}%</span>
      </div>
    )
  }
  return downloaded ? (
    <Button variant="primary" size="sm" icon={<RotateCw className="size-3.5" />} onClick={() => {
      sfx.click()
      onInstall()
    }}>{T('Перезапустить и обновить')}</Button>
  ) : (
    <div className="flex items-center gap-2">
      <Button variant="primary" size="sm" icon={<CloudDownload className="size-3.5" />} onClick={() => {
        sfx.click()
        onDownload()
      }}>{T('Обновить')}</Button>
      {onDetails && (
        <Button variant="ghost" size="sm" onClick={() => {
          sfx.click()
          onDetails()
        }}>{T('Подробнее')}</Button>
      )}
    </div>
  )
}
