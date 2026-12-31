import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  Download,
  ExternalLink,
  ImageIcon,
  Loader,
  RotateCcw,
  Scale,
  Users
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { ImageZoom } from '@/components/common/ImageZoom'
import { shellApi, statsApi } from '@/lib/api'
import { markdownToText } from '@/lib/markdown'
import { formatCount, formatDate, formatExact, formatRelative } from '@/lib/format'
import type { ProjectPage } from '../../../electron/preload/index'

import { T } from '@/lib/t'
const TYPE_LABEL: Record<string, string> = {
  mod: T('Мод'),
  modpack: T('Модпак'),
  resourcepack: T('Ресурспак'),
  shader: T('Шейдер'),
  datapack: T('Датапак')
}

const LOADER_LABEL: Record<string, string> = {
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge',
  quilt: 'Quilt'
}

const SIDE_LABEL: Record<string, string> = {
  required: T('обязателен'),
  optional: T('по желанию'),
  unsupported: T('не поддерживается')
}

const LICENSE_LABEL: Record<string, string> = {
  MIT: 'MIT',
  'Apache-2.0': 'Apache 2.0',
  'LGPL-3.0-only': 'LGPL 3.0',
  'GPL-3.0-only': 'GPL 3.0',
  'CC0-1.0': 'CC0',
  'ARR-1.0': T('Все права защищены'),
  'Polyform-Shield-1.0.0': 'Polyform Shield'
}

function licenseLabel(raw: string): string {
  if (!raw) return ''
  return LICENSE_LABEL[raw] ?? raw.replace(/^LicenseRef-/, '').replace(/-/g, ' ')
}

export function ProjectPageModal({
  open,
  slug,
  onClose
}: {
  open: boolean
  slug: string | null
  onClose: () => void
}): JSX.Element | null {
  const [page, setPage] = useState<ProjectPage | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fullText, setFullText] = useState(false)
  const [broken, setBroken] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!open || !slug) return undefined
    let alive = true
    setLoading(true)
    setError(null)
    setPage(null)
    setFullText(false)
    setBroken({})
    void statsApi.project(slug).then((res) => {
      if (!alive) return
      setLoading(false)
      if (res.ok && res.page) setPage(res.page)
      else setError(res.warning ?? T('Страница проекта не загрузилась'))
    })
    return () => {
      alive = false
    }
  }, [open, slug])

  const body = useMemo(() => (page ? markdownToText(page.body) : ''), [page])

  const gallery = useMemo(() => page?.gallery.map((g) => g.url) ?? [], [page])

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={880}
      title={page?.title}
      description={
        page
          ? `${page.author ? T('от {author} · ', { author: page.author }) : ''}${TYPE_LABEL[page.projectType] ?? page.projectType}`
          : undefined
      }
      footer={
        <Button variant="ghost" disabled={!page || loading} icon={<ExternalLink className="size-4" />} onClick={() => {
          if (page) void shellApi.open(`https://modrinth.com/${page.slug}`)
        }}>{T('Открыть на Modrinth')}</Button>
      }
    >
      <div className="max-h-[68vh] overflow-y-auto px-6 pb-6">
        {loading && (
          <div className="flex items-center gap-2.5 py-10 text-[13px] text-[var(--text-mute)]">
            <Loader className="size-4 animate-spin" />{T('Загружаем страницу проекта…')}</div>
        )}

        {error && (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-[13px] text-[var(--text-dim)]">{error}</p>
            <Button
              variant="soft"
              size="sm"
              icon={<RotateCcw className="size-4" />}
              onClick={() => {
                if (!slug) return
                setLoading(true)
                setError(null)
                void statsApi.project(slug).then((res) => {
                  setLoading(false)
                  if (res.ok && res.page) setPage(res.page)
                  else setError(res.warning ?? T('Страница проекта не загрузилась'))
                })
              }}
            >{T('Повторить')}</Button>
          </div>
        )}

        {page && !loading && !error && (
          <div className="flex flex-col gap-5">

            <div className="flex items-start gap-4">
              <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-[16px] bg-white/6 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]">
                {page.iconUrl && !broken[page.iconUrl] ? (
                  <img
                    src={page.iconUrl}
                    alt=""
                    className="size-full object-cover"
                    onError={() => setBroken((b) => ({ ...b, [page.iconUrl]: true }))}
                  />
                ) : (
                  <ImageIcon className="size-7 text-[var(--text-mute)]" />
                )}
              </span>

              <div className="min-w-0 grow">
                <p className="text-[13.5px] leading-relaxed text-[var(--text-dim)]">
                  {page.description}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Fact icon={<Download className="size-3.5" />} label={T('Скачиваний')} value={formatCount(page.downloads)} />
                  <Fact icon={<Users className="size-3.5" />} label={T('Подписчиков')} value={formatCount(page.follows)} />
                  <Fact icon={<CalendarDays className="size-3.5" />} label={T('Обновлён')} value={formatRelative(page.updated)} />
                </div>
              </div>
            </div>

            {gallery.length > 0 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {gallery.map((url) =>
                  broken[url] ? null : (
                    <ImageZoom
                      key={url}
                      src={url}
                      className="h-24 w-40 shrink-0 rounded-[12px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
                    >
                      <img
                        src={url}
                        alt=""
                        loading="lazy"
                        className="h-full w-full rounded-[12px] object-cover"
                        onError={() => setBroken((b) => ({ ...b, [url]: true }))}
                      />
                    </ImageZoom>
                  )
                )}
              </div>
            )}

            {body && (
              <section>
                <div className="eyebrow mb-2">{T('О проекте')}</div>
                <p
                  className={`whitespace-pre-line text-[13px] leading-relaxed text-[var(--text-dim)] ${
                    fullText ? '' : 'line-clamp-10'
                  }`}
                >
                  {body}
                </p>
                {body.length > 600 && (
                  <button
                    type="button"
                    onClick={() => setFullText((v) => !v)}
                    className="mt-2 text-[12px] text-[var(--text-dim)] underline decoration-white/25 underline-offset-4 hover:text-[var(--text)]"
                  >
                    {fullText ? T('Свернуть') : T('Показать полностью')}
                  </button>
                )}
              </section>
            )}


            {page.latestVersion && (
              <section>
                <div className="eyebrow mb-2">{T('Последняя версия')}</div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-[10px] bg-white/8 px-2.5 py-1 text-[12.5px] font-medium text-[var(--text)]">
                    {page.latestVersion.versionNumber}
                  </span>
                  <span className="text-[12px] text-[var(--text-mute)]">{T('{v} ·{v2}{v3} скачиваний', { v: formatDate(page.latestVersion.published), v2: ' ', v3: formatExact(page.latestVersion.downloads) })}</span>
                </div>
                {page.latestVersion.changelog && (
                  <p className="mt-2.5 line-clamp-6 whitespace-pre-line text-[12.5px] leading-relaxed text-[var(--text-mute)]">
                    {markdownToText(page.latestVersion.changelog)}
                  </p>
                )}
              </section>
            )}


            <section className="flex flex-wrap gap-2">
              {page.loaders.map((l) => (
                <Tag key={l}>{LOADER_LABEL[l] ?? l}</Tag>
              ))}
              {page.gameVersions.slice(0, 10).map((v) => (
                <Tag key={v} muted>
                  {v}
                </Tag>
              ))}
              {page.license && (
                <Tag muted>
                  <Scale className="size-3" />
                  {licenseLabel(page.license)}
                </Tag>
              )}
              {page.clientSide && (
                <Tag muted>{T('Клиент: {v}', { v: SIDE_LABEL[page.clientSide] ?? page.clientSide })}</Tag>
              )}
              {page.serverSide && (
                <Tag muted>{T('Сервер: {v}', { v: SIDE_LABEL[page.serverSide] ?? page.serverSide })}</Tag>
              )}
            </section>


            {(page.sourceUrl || page.issuesUrl || page.wikiUrl) && (
              <section className="flex flex-wrap gap-2">
                {page.sourceUrl && (
                  <LinkButton href={page.sourceUrl} label={T('Исходный код')} />
                )}
                {page.issuesUrl && <LinkButton href={page.issuesUrl} label={T('Замечания')} />}
                {page.wikiUrl && <LinkButton href={page.wikiUrl} label={T('Вики')} />}
              </section>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

function Fact({
  icon,
  label,
  value
}: {
  icon: React.ReactNode
  label: string
  value: string
}): JSX.Element {
  return (
    <span className="flex items-center gap-1.5 rounded-[10px] bg-white/5 px-2.5 py-1.5 text-[11.5px] text-[var(--text-mute)]">
      <span className="text-[var(--text-dim)]">{icon}</span>
      {label}: <span className="text-[var(--text-dim)]">{value}</span>
    </span>
  )
}

function Tag({ children, muted }: { children: React.ReactNode; muted?: boolean }): JSX.Element {
  return (
    <span
      className={`flex items-center gap-1 rounded-[8px] px-2 py-1 text-[11px] ${
        muted ? 'bg-white/5 text-[var(--text-mute)]' : 'bg-white/10 text-[var(--text-dim)]'
      }`}
    >
      {children}
    </span>
  )
}

function LinkButton({ href, label }: { href: string; label: string }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => void shellApi.open(href)}
      className="flex items-center gap-1.5 rounded-[10px] bg-white/5 px-3 py-1.5 text-[12px] text-[var(--text-dim)] transition-colors hover:bg-white/9 hover:text-[var(--text)]"
    >
      <ExternalLink className="size-3.5" />
      {label}
    </button>
  )
}
