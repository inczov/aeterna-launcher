import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  ChevronDown,
  Cpu,
  Download,
  FolderOpen,
  HardDrive,
  Loader2,
  Play as PlayIcon,
  Power,
  RefreshCw,
  Terminal,
  Trash2,
  X
} from 'lucide-react'
import clsx from 'clsx'
import { BuildTile, LoaderChip } from '@/components/common/BuildCard'
import { Avatar } from '@/components/common/Avatar'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Controls'
import { VersionPicker } from '@/components/features/VersionPicker'
import { useCurrentBuild } from '@/lib/useCurrentBuild'
import { useInstances, useActiveInstance } from '@/store/instances'
import { effectiveRam, formatGb } from '@/lib/memory'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import { useAccounts, useActiveAccount } from '@/store/accounts'
import { appApi, formatBytes, formatSpeed, gameApi, isDesktop, javaApi, shellApi } from '@/lib/api'
import { sfx } from '@/lib/sound'
import type { InstallProgress, JavaInfo, LogLine, McVersion, VersionMeta } from '@/types'

import { T } from '@/lib/t'
type Phase = 'idle' | 'installing' | 'launching' | 'running' | 'stopping' | 'stopped' | 'error'

const CATEGORY_LABEL: Record<string, string> = {
  client: T('Клиент'),
  library: T('Библиотеки'),
  asset: T('Ресурсы'),
  log4j: T('Логгер'),
  meta: T('Метаданные')
}

export function Play(): JSX.Element {
  const toast = useUi((s) => s.toast)
  const go = useUi((s) => s.go)
  const setLaunch = useUi((s) => s.setLaunch)

  const logs = useUi((s) => s.logs)
  const addLog = useUi((s) => s.addLog)
  const clearLogs = useUi((s) => s.clearLogs)

  const settings = useSettings()
  const accounts = useAccounts((s) => s.accounts)
  const refreshAccounts = useAccounts((s) => s.refresh)
  const account = useActiveAccount()

  const build = useCurrentBuild()
  const activeInstance = useActiveInstance()
  const refreshInstances = useInstances((s) => s.refresh)
  const updateInstance = useInstances((s) => s.update)

  const [totalMem, setTotalMem] = useState(0)
  const gameRam = effectiveRam(
    settings.ramAuto,
    settings.ram,
    build.mods ?? 0,
    totalMem
  )

  const [versions, setVersions] = useState<McVersion[]>([])
  const [versionsLoading, setVersionsLoading] = useState(true)
  const [versionId, setVersionId] = useState(settings.defaultVersion)
  const [meta, setMeta] = useState<VersionMeta | null>(null)
  const [metaLoading, setMetaLoading] = useState(false)

  const [phase, setPhase] = useState<Phase>(() => {
    const phase = useUi.getState().launch.phase
    return phase === 'running' ? 'running' : phase === 'stopping' ? 'stopping' : 'idle'
  })
  const [progress, setProgress] = useState<InstallProgress | null>(null)
  const [consoleOpen, setConsoleOpen] = useState(true)
  const [javaInfo, setJavaInfo] = useState<JavaInfo | null>(null)
  const [javaOk, setJavaOk] = useState(true)

  const logRef = useRef<HTMLDivElement>(null)
  const pushLog = useCallback(
    (level: LogLine['level'], text: string) => addLog(level, text),
    [addLog]
  )

  useEffect(() => gameApi.onInstallProgress((p) => {
    setProgress(p)
    if (p.phase === 'done' || p.phase === 'error' || p.phase === 'cancelled') setPhase('idle')
  }), [])

  useEffect(() => {
    void gameApi.installStatus().then((status) => {
      if (!status.installing || !status.progress) return
      setProgress(status.progress)
      setPhase('installing')
    })
  }, [])

  useEffect(() => gameApi.onLog((line) => pushLog(line.level, line.text)), [pushLog])

  useEffect(() =>
    gameApi.onExit(({ code }) => {
      setPhase(code === 0 ? 'stopped' : 'error')
      sfx.click()
      toast({
        tone: code === 0 ? 'info' : 'warn',
        title: code === 0 ? T('Игра закрыта') : T('Игра завершилась с кодом {code}', { code })
      })
    }), [pushLog, toast])

  useEffect(() => {
    logRef.current && (logRef.current.scrollTop = logRef.current.scrollHeight)
  }, [logs])


  useEffect(() => {
    void appApi.info().then((i) => setTotalMem(i.totalMem))
  }, [])



  const loadVersions = useCallback(async () => {
    setVersionsLoading(true)
    try {
      const data = await gameApi.manifest(settings.gameDir)
      setVersions(data.versions)
      setVersionId((current) => current || settings.defaultVersion || data.latest.release)
    } catch (err) {
      pushLog('ERROR', T('Не удалось получить список версий: {v}', { v: err instanceof Error ? err.message : err }))
    } finally {
      setVersionsLoading(false)
    }
  }, [settings.gameDir, settings.defaultVersion, pushLog])

  useEffect(() => {
    void refreshAccounts()
    void loadVersions()
  }, [refreshAccounts, loadVersions])


  useEffect(() => {
    if (!versionId) return
    let cancelled = false
    setMetaLoading(true)
    void gameApi
      .versionMeta(settings.gameDir, versionId, settings.activeInstance)
      .then(async (m) => {
        if (cancelled) return
        setMeta(m)
        const java = await javaApi.recommended(m.requiredJava, settings.javaPath)
        if (cancelled) return
        setJavaInfo(java.info)
        setJavaOk(java.matches)
      })
      .catch((err) => {
        if (!cancelled) pushLog('WARN', T('Метаданные версии недоступны: {v}', { v: String(err) }))
      })
      .finally(() => !cancelled && setMetaLoading(false))
    return () => {
      cancelled = true
    }
  }, [versionId, settings.gameDir, settings.javaPath, settings.activeInstance, pushLog])

  const selected = useMemo(() => versions.find((v) => v.id === versionId), [versions, versionId])


  const installed =
    activeInstance && activeInstance.versionId === versionId
      ? activeInstance.installed
      : Boolean(selected?.installed ?? meta?.installed)


  const pickVersion = (id: string): void => {
    setVersionId(id)
    if (activeInstance && activeInstance.versionId !== id) {
      void updateInstance(activeInstance.id, { versionId: id }).then(() => {
        toast({
          tone: 'info',
          title: T('Версия сборки «{name}» - {id}', { name: activeInstance.name, id }),
          description: T('Файлы новой версии скачаются кнопкой «Скачать».')
        })
      })
    }
  }


  useEffect(() => {
    if (activeInstance?.versionId) setVersionId(activeInstance.versionId)
  }, [activeInstance?.id, activeInstance?.versionId])


  const launchRequest = useUi((s) => s.launchRequest)
  const launchRef = useRef<() => Promise<void>>(async () => {})
  const consumeLaunch = useUi((s) => s.consumeLaunch)

  useEffect(() => {
    if (launchRequest === 0) return

    if (versionsLoading) return
    if (settings.defaultVersion && settings.defaultVersion !== versionId) {
      setVersionId(settings.defaultVersion)
      return
    }
    if (!meta || meta.id !== versionId) return
    consumeLaunch(launchRequest)
    void launchRef.current()
  }, [launchRequest, versionsLoading, settings.defaultVersion, versionId, meta, consumeLaunch])



  const install = async (): Promise<void> => {
    setPhase('installing')
    setProgress(null)
    clearLogs()
    sfx.click()
    pushLog('INFO', T('=== Aeterna · установка {versionId} ===', { versionId }))
    pushLog('INFO', T('Папка игры: {gameDir}', { gameDir: settings.gameDir }))

    const result = await gameApi.install(settings.gameDir, versionId, settings.activeInstance)

    if (result.ok) {
      pushLog('INFO', T('Версия установлена'))
      sfx.success()
      toast({ tone: 'success', title: T('Minecraft {versionId} установлен', { versionId }) })
      await loadVersions()
      await refreshInstances()
      const metaAfter = await gameApi.versionMeta(settings.gameDir, versionId, settings.activeInstance)
      setMeta(metaAfter)
    } else if (result.message && !/отменена|cancel/i.test(result.message)) {
      pushLog('ERROR', result.message)
      sfx.error()
      toast({ tone: 'error', title: T('Ошибка установки'), description: result.message })
    } else {
      pushLog('WARN', T('Установка отменена'))
    }
    setPhase('idle')
    setProgress(null)
  }

  const launch = async (): Promise<void> => {
    if (!account) {
      toast({
        tone: 'warn',
        title: T('Нужен аккаунт'),
        description: T('Добавь лицензию в разделе «Аккаунты», затем запускай игру.')
      })
      go('accounts')
      return
    }

    if (!installed) {
      toast({
        tone: 'warn',
        title: T('Версия не установлена'),
        description: T('Сначала скачай Minecraft {versionId}.', { versionId })
      })
      return
    }

    setPhase('launching')
    setLaunch({ phase: 'starting', versionId })
    clearLogs()
    sfx.launch()
    pushLog('INFO', T('=== Aeterna · запуск Minecraft {versionId} ===', { versionId }))
    pushLog('INFO', T('Аккаунт: {username}', { username: account.username }))
    pushLog('INFO', T('Память: {v}', { v: formatGb(gameRam) }))

    const result = await gameApi.launch({
      gameDir: settings.gameDir,
      versionId,
      accountId: account.id,
      ram: gameRam,
      javaPath: settings.javaPath || undefined,
      fullscreen: settings.fullscreen,
      width: settings.gameWidth,
      height: settings.gameHeight,
      showConsole: settings.showConsole,
      instanceId: settings.activeInstance
    })

    if (!result.ok) {
      pushLog('ERROR', result.message ?? T('Не удалось запустить игру'))
      sfx.error()
      toast({ tone: 'error', title: T('Не удалось запустить'), description: result.message })
      setPhase('error')
      setLaunch({ phase: 'error' })
      return
    }

    pushLog('INFO', `Java: ${result.javaVersion} (${result.javaPath})`)
    pushLog('INFO', T('PID процесса: {pid}', { pid: result.pid }))
    if (result.warning) {
      pushLog('WARN', result.warning)
      toast({ tone: 'warn', title: T('Внимание'), description: result.warning })
    }

    setPhase('running')
    setLaunch({ phase: 'running', versionId })
  }


  launchRef.current = launch

  const stop = async (): Promise<void> => {
    setPhase('stopping')
    await gameApi.stop()
    pushLog('WARN', T('Игра остановлена пользователем'))
    setPhase('stopped')
  }

  const busy = phase === 'installing' || phase === 'launching' || phase === 'running' || phase === 'stopping'
  const stopping = phase === 'stopping'


  useEffect(() => {
    setLaunch({
      phase: phase === 'installing' || phase === 'launching' ? 'starting' : phase,
      progress: progress?.progress ?? 0,
      task: progress?.phase === 'natives' ? T('Распаковка библиотек') : (progress?.file ?? ''),
      versionId
    })
  }, [phase, progress, versionId, setLaunch])



  const pct = Math.round((progress?.progress ?? 0) * 100)

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mx-auto flex max-w-[900px] flex-col gap-4">

        <section className="panel relative overflow-hidden p-5">
          <div className="relative flex flex-wrap items-start gap-5">
            <BuildTile build={build} size={58} />

            <div className="min-w-0 grow">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="h1">{build.name}</h1>
                <LoaderChip loader={build.loader} />
              </div>
              <p className="mt-1.5 max-w-[56ch] text-[12.5px] leading-relaxed text-[var(--text-dim)]">
                {build.description}
              </p>

              <div className="mt-3.5 max-w-[420px]">
                <label className="mb-1.5 block text-[11px] font-medium text-[var(--text-mute)]">{T('Версия Minecraft')}</label>
                <VersionPicker
                  versions={versions}
                  selected={versionId}
                  onSelect={pickVersion}
                  loading={versionsLoading}
                />
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-2.5">
              <AnimatePresence mode="wait">
                {phase === 'running' || phase === 'launching' ? (
                  <motion.div
                    key="running"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                  >
                    <Button
                      variant="danger"
                      size="lg"
                      loading={stopping}
                      icon={<Power className="size-4" />}
                      onClick={() => void stop()}
                    >{T('Остановить')}</Button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                  >
                    <Button
                      size="lg"
                      variant="soft"
                      icon={<PlayIcon className="size-4 fill-current" />}
                      onClick={() => void launch()}
                      disabled={!installed || !isDesktop}
                      className="border border-[rgba(var(--accent-rgb),0.4)] bg-[rgba(var(--accent-rgb),0.12)] text-[var(--accent-2)] shadow-none hover:bg-[rgba(var(--accent-rgb),0.2)]"
                    >{T('Играть')}</Button>
                  </motion.div>
                )}
              </AnimatePresence>

              {phase !== 'running' && phase !== 'launching' && (
                <Button
                  variant="soft"
                  size="sm"
                  loading={phase === 'installing'}
                  disabled={installed || busy}
                  icon={installed ? <HardDrive className="size-4" /> : <Download className="size-4" />}
                  onClick={() => void install()}
                >
                  {installed ? T('Установлено') : T('Скачать')}
                </Button>
              )}

              {phase === 'installing' && (
                <Button
                  variant="danger"
                  size="sm"
                  icon={<X className="size-4" />}
                  onClick={() => void gameApi.cancelInstall()}
                >{T('Отменить')}</Button>
              )}
            </div>
          </div>


          <div className="relative mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-[var(--text-mute)]">
            <span className="flex items-center gap-1.5">
              <Cpu className="size-3.5" />
              {formatGb(gameRam)}
            </span>
            {meta && (
              <span className="flex items-center gap-1.5">
                <HardDrive className="size-3.5" />{T('{libraries} библиотек', { libraries: meta.libraries })}</span>
            )}
            {meta?.requiredJava && (
              <span className="flex items-center gap-1.5">
                Java {meta.requiredJava}+
                {javaInfo && (
                  <span className="text-[var(--text-mute)]">{T('· найдена {major} ({version})', { major: javaInfo.major, version: javaInfo.version })}</span>
                )}
              </span>
            )}
            {account ? (
              <span className="flex items-center gap-1.5">
                <Avatar
                  name={account.username}
                  size={18}
                  skinUrl={account.skinUrl}
                  skinId={account.id}
                />
                {account.username}
              </span>
            ) : (
              <button
                type="button"
                onMouseEnter={() => sfx.hover()}
                onClick={() => go('accounts')}
                className="flex items-center gap-1.5 text-[var(--accent-2)] hover:opacity-75"
              >{T('Аккаунт не выбран - добавить')}</button>
            )}
            <span className="grow" />
            <button
              type="button"
              onMouseEnter={() => sfx.hover()}
              onClick={() => void shellApi.showItem(activeInstance?.dir ?? settings.gameDir)}
              className="flex items-center gap-1.5 text-[var(--text-mute)] transition-colors hover:text-[var(--text-dim)]"
            >
              <FolderOpen className="size-3.5" />{T('Папка сборки')}</button>
          </div>


          <AnimatePresence>
            {metaLoading === false && !javaOk && meta?.requiredJava && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="relative mt-3 overflow-hidden"
              >
                <div className="flex items-start gap-2.5 rounded-[12px] border border-[rgba(var(--accent-rgb),0.28)] bg-[rgba(var(--accent-rgb),0.08)] px-3.5 py-2.5">
                  <AlertTriangle className="mt-px size-4 shrink-0 text-[var(--warn)]" />
                  <span className="text-[12px] leading-relaxed text-[var(--accent-2)]">{T('Для Minecraft {versionId} нужна Java {requiredJava}, но подходящей не найдено{v}. Укажи путь к JDK в настройках → Запуск.', { versionId, requiredJava: meta.requiredJava, v: javaInfo ? T(' (сейчас выбрана {major})', { major: javaInfo.major }) : '' })}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>


          <AnimatePresence>
            {progress && phase === 'installing' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="relative overflow-hidden"
              >
                <div className="pt-4">
                  <div className="mb-2 flex items-center justify-between gap-3 text-[12px]">
                    <span className="flex min-w-0 items-center gap-2 text-[var(--text-dim)]">
                      <Loader2 className="size-3.5 shrink-0 animate-spin" />
                      <span className="truncate">
                        {progress.phase === 'planning'
                          ? T('Подготовка…')
                          : progress.phase === 'natives'
                            ? T('Распаковка нативных библиотек…')
                            : (progress.label ?? progress.file)}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-[var(--text-mute)]">{pct}%</span>
                  </div>

                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      className="h-full rounded-full"
                      style={{
                        background: `${build.accent[0]}b3`
                      }}
                      animate={{ width: `${pct}%` }}
                      transition={{ ease: 'easeOut', duration: 0.3 }}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-mute)]">
                    <span>
                      {CATEGORY_LABEL[progress.category] ?? progress.category}
                      {progress.filesTotal > 0 && T(' · файл {filesDone} из {filesTotal}', { filesDone: progress.filesDone, filesTotal: progress.filesTotal })}
                    </span>
                    <span className="tabular-nums">
                      {formatBytes(progress.downloadedBytes)}
                      {progress.totalBytes > 0 && ` / ${formatBytes(progress.totalBytes)}`}
                      {progress.speedBytesPerSecond > 0 && ` · ${formatSpeed(progress.speedBytesPerSecond)}`}
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>


        {accounts.length > 1 && (
          <section className="panel p-4">
            <div className="mb-3 text-[12px] font-medium text-[var(--text-dim)]">{T('Активный аккаунт')}</div>
            <div className="flex flex-wrap gap-2">
              {accounts.map((a) => (
                <div
                  key={a.id}
                  className={clsx(
                    'flex items-center gap-2.5 rounded-[12px] px-3 py-2',
                    a.id === account?.id ? 'bg-white/8 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]' : 'bg-white/4'
                  )}
                >
                  <Avatar
                    name={a.username}
                    size={26}
                    skinUrl={a.skinUrl}
                    skinId={a.id}
                  />
                  <span className="text-[12.5px] text-[var(--text)]">{a.username}</span>
                </div>
              ))}
            </div>
          </section>
        )}


        <section className="panel overflow-hidden">
          <header className="flex items-center gap-3 border-b border-[var(--stroke)] px-4 py-3">
            <Terminal className="size-4 text-[var(--text-dim)]" />
            <span className="text-[13px] font-medium text-[var(--text)]">{T('Консоль')}</span>
            <span className="rounded-[6px] bg-white/6 px-1.5 py-0.5 text-[10.5px] tabular-nums text-[var(--text-dim)]">
              {logs.length}
            </span>

            <div className="grow" />

            <button
              type="button"
              aria-label={T('Обновить список версий')}
              onMouseEnter={() => sfx.hover()}
              onClick={() => void loadVersions()}
              className="grid size-8 place-items-center rounded-[10px] text-[var(--text-mute)] transition-colors hover:bg-white/8 hover:text-[var(--text-dim)]"
            >
              <RefreshCw className={clsx('size-4', versionsLoading && 'animate-spin')} />
            </button>

            <Segmented
              layoutId="console-mode"
              value={consoleOpen ? 'on' : 'off'}
              options={[
                { value: 'on', label: T('Открыта') },
                { value: 'off', label: T('Свернута') }
              ]}
              onChange={(v) => setConsoleOpen(v === 'on')}
            />

            <button
              type="button"
              aria-label={T('Очистить консоль')}
              onMouseEnter={() => sfx.hover()}
              onClick={() => clearLogs()}
              className="grid size-8 place-items-center rounded-[10px] text-[var(--text-mute)] transition-colors hover:bg-white/8 hover:text-[var(--text-dim)]"
            >
              <Trash2 className="size-4" />
            </button>

            <button
              type="button"
              aria-label={T('Свернуть')}
              onMouseEnter={() => sfx.hover()}
              onClick={() => setConsoleOpen((v) => !v)}
              className="grid size-8 place-items-center rounded-[10px] text-[var(--text-mute)] transition-colors hover:bg-white/8 hover:text-[var(--text-dim)]"
            >
              <ChevronDown
                className={clsx('size-4 transition-transform duration-200', !consoleOpen && 'rotate-180')}
              />
            </button>
          </header>

          <AnimatePresence initial={false}>
            {consoleOpen && (
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: 260 }}
                exit={{ height: 0 }}
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div ref={logRef} className="selectable h-[260px] overflow-y-auto px-4 py-3">
                  {logs.length === 0 ? (
                    <div className="mute py-8 text-center text-[12px]">
                      {isDesktop
                        ? T('Нажми «Скачать» для установки версии или «Играть», чтобы увидеть процесс запуска.')
                        : T('В браузере запуск игры недоступен - открой приложение Aeterna.')}
                    </div>
                  ) : (
                    logs.map((line, i) => (
                      <div key={i} className="mono flex gap-2.5 py-[2px] leading-relaxed">
                        <span className="shrink-0 text-[var(--text-mute)]">{line.time}</span>
                        <span
                          className="w-[46px] shrink-0 font-medium"
                          style={{
                            color:
                              line.level === 'ERROR'
                                ? 'var(--danger)'
                                : line.level === 'WARN'
                                  ? 'var(--warn)'
                                  : line.level === 'DEBUG'
                                    ? 'var(--text-mute)'
                                    : 'var(--success)'
                          }}
                        >
                          {line.level}
                        </span>
                        <span className="whitespace-pre-wrap break-all text-[var(--text-dim)]">{line.text}</span>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>
    </div>
  )
}
