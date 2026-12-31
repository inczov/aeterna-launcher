import { gameApi } from '@/lib/api'
import { useInstances } from '@/store/instances'
import { useSettings } from '@/store/settings'
import { T } from '@/lib/t'

export interface AiBuildRequest {
  action: 'build'
  name: string
  version: string
  loader: string
  mods: string[]
}

export interface AiBuildResult {
  ok: boolean
  text: string
}

export function parseBuildRequest(text: string): AiBuildRequest | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const value = JSON.parse(text.slice(start, end)) as Record<string, unknown>
    if (value.action !== 'build') return null
    const version = String(value.version ?? '').trim()
    if (!version) return null
    const name = String(value.name ?? '').trim().slice(0, 80) || `Сборка ${version}`
    const loader = String(value.loader ?? 'vanilla').trim().toLowerCase()
    const mods = Array.isArray(value.mods)
      ? value.mods
          .map((m) => String(m).trim().toLowerCase())
          .filter((m) => /^[a-z0-9_.-]+$/.test(m))
          .slice(0, 30)
      : []
    return { action: 'build', name, version, loader, mods }
  } catch {
    return null
  }
}

export async function executeBuildRequest(
  req: AiBuildRequest,
  versions: string[]
): Promise<AiBuildResult> {
  if (versions.length && !versions.includes(req.version)) {
    return {
      ok: false,
      text: T('Версии {v} нет в списке доступных. Ближайшие: {list}.', {
        v: req.version,
        list: versions.slice(0, 6).join(', ')
      })
    }
  }

  const loaderMap: Record<string, string> = {
    fabric: 'Fabric',
    forge: 'Forge',
    neoforge: 'NeoForge',
    quilt: 'Quilt',
    vanilla: 'Vanilla'
  }
  const loader = loaderMap[req.loader] ?? 'Vanilla'
  const created = await useInstances.getState().create({
    name: req.name,
    versionId: req.version,
    loader,
    loaderVersion: '',
    mods: 0
  })
  if (!created) {
    return { ok: false, text: T('Не удалось создать сборку «{name}».', { name: req.name }) }
  }

  useSettings.getState().set('activeInstance', created.id)
  const gameDir = useSettings.getState().gameDir
  const installed: string[] = []
  const failed: string[] = []

  for (const slug of req.mods) {
    try {
      const reply = await gameApi.installProjectFile(gameDir, created.id, slug, 'mod')
      if (reply.ok) installed.push(slug)
      else failed.push(slug)
    } catch {
      failed.push(slug)
    }
  }
  await useInstances.getState().refresh()

  let text = T('Сборка «{name}» создана. Версия {v}, загрузчик {loader}.', {
    name: created.name,
    v: created.versionId,
    loader: created.loader
  })
  if (installed.length) text += ' ' + T('Установлено модов: {n}.', { n: installed.length })
  if (failed.length) {
    text += ' ' + T('Не установились (нет версии для этой игры): {list}.', { list: failed.join(', ') })
  }
  return { ok: true, text }
}
