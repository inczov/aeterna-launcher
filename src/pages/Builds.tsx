import { Migration } from '@/components/features/Migration'
import { useEffect, useState } from 'react'
import { useT } from '@/lib/i18n'
import { motion } from 'framer-motion'
import { FolderInput, Package, Plus, Sparkles } from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import HoldButton from '@/components/ui/HoldButton'
import { CreateBuildModal } from '@/components/features/CreateBuildModal'
import { EditBuildModal } from '@/components/features/EditBuildModal'
import { ModpackPicker } from '@/components/features/ModpackPicker'
import { LocalBuildRow } from '@/components/features/LocalBuildRow'
import { gameApi } from '@/lib/api'
import { importDroppedFiles } from '@/lib/fileDrop'
import { useInstances } from '@/store/instances'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import { useInstaller } from '@/store/installer'
import type { Instance } from '@/types'
import type { LiveModpack } from '../../electron/preload/index'

import { T } from '@/lib/t'
export function Builds(): JSX.Element {
  const t = useT()
  const instances = useInstances((s) => s.instances)
  const loading = useInstances((s) => s.loading)
  const error = useInstances((s) => s.error)
  const refresh = useInstances((s) => s.refresh)
  const create = useInstances((s) => s.create)
  const update = useInstances((s) => s.update)
  const importFolder = useInstances((s) => s.importFolder)
  const remove = useInstances((s) => s.remove)
  const duplicate = useInstances((s) => s.duplicate)
  const installModpack = useInstances((s) => s.installModpack)

  const go = useUi((s) => s.go)
  const openBuild = useUi((s) => s.openBuild)
  const toast = useUi((s) => s.toast)
  const requestLaunch = useUi((s) => s.requestLaunch)
  const gameDir = useSettings((s) => s.gameDir)
  const activeId = useSettings((s) => s.activeInstance)
  const setSetting = useSettings((s) => s.set)
  const dirOk = useInstances((s) => s.dirOk)

  const installProgress = useInstaller((s) => s.progress)
  const installerActive = useInstaller((s) => s.active)

  const [creating, setCreating] = useState(false)
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<Instance | null>(null)
  const [buildToRemove, setBuildToRemove] = useState<Instance | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const orderKey = `aeterna.build-order:${gameDir}`
  const [order, setOrder] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(orderKey)
      const parsed = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(orderKey)
      const parsed = raw ? JSON.parse(raw) : []
      setOrder(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [])
    } catch {
      setOrder([])
    }
  }, [orderKey])

  const own = instances
    .filter((i) => !i.legacy)
    .sort((a, b) => {
      const ia = order.indexOf(a.id)
      const ib = order.indexOf(b.id)
      if (ia < 0 && ib < 0) return 0
      if (ia < 0) return 1
      if (ib < 0) return -1
      return ia - ib
    })

  const moveBuild = (from: number, to: number): void => {
    const ids = own.map((i) => i.id)
    if (from < 0 || to < 0 || from >= ids.length || to >= ids.length) return
    const [moved] = ids.splice(from, 1)
    ids.splice(to, 0, moved)
    setOrder(ids)
    try {
      window.localStorage.setItem(orderKey, JSON.stringify(ids))
    } catch {
    }
  }

  useEffect(() => {
    void refresh()
  }, [refresh])

  const play = (id: string, versionId: string): void => {
    setSetting('activeInstance', id)
    setSetting('defaultVersion', versionId)
    requestLaunch()
    go('play')
  }

  const install = async (id: string, versionId: string): Promise<void> => {
    setBusy(id)
    const result = await gameApi.install(gameDir, versionId, id)
    setBusy(null)
    if (result.ok) {
      await refresh()
      toast({ tone: 'success', title: T('Minecraft {versionId} скачан', { versionId }) })
    } else {
      toast({ tone: 'error', title: T('Не удалось скачать версию'), description: result.message })
    }
  }


  const repair = async (id: string, name: string): Promise<void> => {
    setBusy(id)
    const result = await gameApi.repairInstance(gameDir, id)
    setBusy(null)
    if (result.ok) {
      await refresh()
      toast({ tone: 'success', title: T('Сборка «{name}» проверена', { name }), description: T('Недостающие файлы скачаны') })
    } else {
      toast({ tone: 'error', title: T('Не удалось починить сборку'), description: result.message })
    }
  }


  const duplicateBuild = async (id: string): Promise<void> => {
    setBusy(id)
    const copy = await duplicate(id)
    setBusy(null)
    if (copy) {
      toast({
        tone: 'success',
        title: T('Создана копия «{name}»', { name: copy.name }),
        description: T('Папка instances/{id}', { id: copy.id })
      })
    } else {
      toast({ tone: 'error', title: T('Не удалось дублировать сборку') })
    }
  }


  const exportBuild = async (id: string): Promise<void> => {
    const result = await gameApi.exportInstance(gameDir, id)
    if (!result.ok) {
      toast({ tone: 'error', title: T('Не удалось экспортировать сборку'), description: result.message })
      return
    }
    if (result.canceled) return
    toast({
      tone: 'success',
      title: T('Сборка экспортирована'),
      description: result.path
    })
  }


  const importFolderFromDisk = async (): Promise<void> => {
    const dir = await window.aeterna?.dialog.pickDirectory()
    if (!dir) return
    const created = await importFolder(dir)
    if (created) {
      toast({
        tone: 'success',
        title: T('Сборка «{name}» импортирована', { name: created.name }),
        description: T('{v} · папка instances/{id}', { v: created.versionId || T('версия не найдена'), id: created.id })
      })
    } else {
      toast({ tone: 'error', title: T('Не удалось импортировать сборку') })
    }
  }

  const [migrating, setMigrating] = useState(false)
  const pickModpack = async (pack: LiveModpack): Promise<void> => {
    setPicking(false)
    setBusy('modpack')
    const instance = await installModpack(pack.slug, pack.iconUrl)
    setBusy(null)
    if (instance) {
      setSetting('activeInstance', instance.id)
      toast({
        tone: 'success',
        title: T('Сборка «{name}» скачана', { name: instance.name }),
        description: T('{mods} модов · папка instances/{id}', { mods: instance.mods, id: instance.id })
      })
    } else {
      toast({ tone: 'error', title: T('Не удалось скачать сборку') })
    }
  }

  return (
    <div className="h-full overflow-y-auto p-5">
      <PageHeader
        title={t('page.builds.title')}
        subtitle={
          own.length
            ? T('{length} сборок в папке instances', { length: own.length })
            : T('Всё, что скачано, лежит здесь - у каждой сборки своя папка')
        }
        actions={
          <>
            <Button
              variant="soft"
              size="sm"
              icon={<FolderInput className="size-4" />}
              onClick={() => {
                void importFolderFromDisk()
              }}
            >{T('Импортировать')}</Button>
            <Button
              variant="soft"
              size="sm"
              icon={<Sparkles className="size-4" />}
              onClick={() => {
                setMigrating(true)
              }}
            >{T('Переезд из другого лаунчера')}</Button>
            <Button
              variant="soft"
              size="sm"
              icon={<Package className="size-4" />}
              onClick={() => setPicking(true)}
              disabled={busy === 'modpack'}
            >{T('Установить модпак')}</Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="size-4" />}
              onClick={() => setCreating(true)}
            >{T('Создать сборку')}</Button>
          </>
        }
      />

      {error && (
        <div className="mb-4 rounded-[12px] border border-[rgba(var(--warn-rgb),0.28)] bg-[rgba(var(--warn-rgb),0.09)] px-3.5 py-2.5 text-[12.5px] text-[var(--warn)]">
          {error}
        </div>
      )}


      {!loading && own.length === 0 && dirOk === false && (
        <div className="mb-4 rounded-[12px] border border-[rgba(var(--warn-rgb),0.28)] bg-[rgba(var(--warn-rgb),0.09)] px-3.5 py-2.5 text-[12.5px] text-[var(--warn)]">{T('Папки игры нет по адресу{v}', { v: ' ' })}<span className="mono break-all">{gameDir}</span>{T('. Сборка может лежать в другой папке - проверьте «Настройки → Запуск».')}</div>
      )}

      {busy === 'modpack' && (
        <div className="mb-4 rounded-[12px] border border-[rgba(var(--accent-rgb),0.35)] bg-[rgba(var(--accent-rgb),0.1)] px-3.5 py-2.5 text-[12.5px] text-[var(--text-dim)]">{T('Загружаем сборку и извлекаем её в папку instances…')}</div>
      )}

      {loading && own.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-[62px] rounded-[14px] border border-white/6 bg-white/3" />
          ))}
        </div>
      ) : own.length > 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          <div className="space-y-2">
            {own.map((build, i) => (
              <LocalBuildRow
                key={build.id}
                build={build}
                index={i}
                total={own.length}
                installing={
                  Boolean(installerActive) &&
                  installProgress?.versionId === build.versionId &&
                  !build.installed
                }
                installPercent={
                  installerActive && installProgress?.versionId === build.versionId
                    ? Math.round(installProgress.progress * 100)
                    : 0
                }
                onOpen={() => openBuild(build.id)}
                onPlay={() => play(build.id, build.versionId)}
                onInstall={() => {
                  void install(build.id, build.versionId)
                }}
                onRepair={() => {
                  void repair(build.id, build.name)
                }}
                onEdit={() => setEditing(build)}
                onDuplicate={() => {
                  void duplicateBuild(build.id)
                }}
                onExport={() => {
                  void exportBuild(build.id)
                }}
                onRemove={() => setBuildToRemove(build)}
                onMove={moveBuild}
                onDropFiles={(items) => {
                  void importDroppedFiles(gameDir, build.id, build.name, 'mods', items)
                }}
                onSelectActive={() => {
                  setSetting('activeInstance', build.id)
                  toast({ tone: 'info', title: T('Выбрана сборка «{name}»', { name: build.name }) })
                }}
                active={activeId === build.id}
              />
            ))}
          </div>
        </motion.div>
      ) : (
        <EmptyState
          icon={<Sparkles className="size-6" />}
          title={T('Сборок пока нет')}
          description={T('Скачай сборку из раздела «Установка модов» - она появится здесь и займёт свою папку в instances. Можно и создать сборку вручную: кнопки для этого наверху.')}
        />
      )}

      <Modal open={migrating} onClose={() => setMigrating(false)} title="Переезд из другого лаунчера">
        {migrating && <Migration onImported={refresh} />}
      </Modal>
      <Modal
        open={buildToRemove !== null}
        onClose={() => setBuildToRemove(null)}
        title={T('Удалить сборку?')}
        description={T('«{v}» и все её моды, конфиги и миры будут удалены с диска.', { v: buildToRemove?.name ?? '' })}
      >
        <div className="flex justify-end px-6 pb-6">
          <HoldButton
            holdTime={2000}
            doneLabel={T('Удалено')}
            onHold={() => {
              const target = buildToRemove
              setBuildToRemove(null)
              if (!target) return
              void remove(target.id).then((ok) => {
                if (ok) toast({ tone: 'info', title: T('Сборка «{name}» удалена', { name: target.name }) })
              })
            }}
          >{T('Удерживайте для удаления')}</HoldButton>
        </div>
      </Modal>

      <CreateBuildModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreate={(data) => {
          if (data.modpack) {
            setPicking(true)
            return
          }
          void create({
            name: data.name,
            versionId: data.mcVersion,
            loader: data.loader,
            loaderVersion: data.loaderVersion,
            mods: 0
          }).then((instance) => {
            if (instance) {

              setSetting('activeInstance', instance.id)
              toast({
                tone: 'success',
                title: T('Сборка «{name}» создана', { name: instance.name }),
                description: T('Minecraft {versionId}{v} - нажми «Установить», чтобы скачать', { versionId: instance.versionId, v: instance.loader !== 'Vanilla' ? ` · ${instance.loader} ${instance.loaderVersion ?? ''}` : '' })
              })
            }
          })
        }}
      />

      <EditBuildModal
        open={editing !== null}
        instance={editing}
        onClose={() => setEditing(null)}
        onSave={(patch) => {
          if (!editing) return
          void update(editing.id, patch).then((changed) => {
            if (changed) {
              toast({
                tone: 'success',
                title: T('Сборка «{name}» сохранена', { name: changed.name }),
                description: `Minecraft ${changed.versionId}${
                  changed.loader !== 'Vanilla' ? ` · ${changed.loader} ${changed.loaderVersion ?? ''}` : ''
                }`
              })
            } else {
              toast({ tone: 'error', title: T('Не удалось сохранить сборку') })
            }
          })
        }}
      />

      <ModpackPicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(pack) => {
          void pickModpack(pack)
        }}
      />
    </div>
  )
}
