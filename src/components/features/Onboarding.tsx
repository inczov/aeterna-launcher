import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import clsx from 'clsx'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  FolderOpen,
  KeyRound,
  MemoryStick,
  UserRound
} from 'lucide-react'
import { LogoMark } from '@/components/Logo'
import { CardSnow } from '@/components/common/CardSnow'
import { AuthAnimation } from '@/components/features/AuthAnimation'
import { Button } from '@/components/ui/Button'
import { Input, Slider, Toggle } from '@/components/ui/Controls'
import { useAccounts } from '@/store/accounts'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import { accountsApi, dialogApi, isDesktop } from '@/lib/api'
import { formatGb } from '@/lib/memory'
import { useRamPlan } from '@/lib/useRamPlan'
import { sfx } from '@/lib/sound'

import { T } from '@/lib/t'
type Step = 'welcome' | 'account' | 'setup' | 'done'
type MsState = 'idle' | 'linking' | 'done' | 'error'

const HEADERS: Record<Step, string> = {
  welcome: T('Первая настройка'),
  account: T('Шаг 1 из 3'),
  setup: T('Шаг 2 из 3'),
  done: T('Шаг 3 из 3')
}

const STEP_ORDER: Step[] = ['welcome', 'account', 'setup', 'done']

export function Onboarding(): JSX.Element | null {
  const booted = useUi((s) => s.booted)
  const onboarded = useSettings((s) => s.onboarded)
  const snow = useSettings((s) => s.snow)
  const sounds = useSettings((s) => s.sounds)
  const ram = useSettings((s) => s.ram)
  const ramAuto = useSettings((s) => s.ramAuto)
  const gameDir = useSettings((s) => s.gameDir)
  const setSetting = useSettings((s) => s.set)

  const refreshAccounts = useAccounts((s) => s.refresh)
  const accounts = useAccounts((s) => s.accounts)
  const activeId = useAccounts((s) => s.activeId)
  const plan = useRamPlan()

  const [step, setStep] = useState<Step>('welcome')
  const [closing, setClosing] = useState(false)

  const [ms, setMs] = useState<MsState>('idle')
  const [msError, setMsError] = useState('')
  const [stage, setStage] = useState('')
  const [nick, setNick] = useState('')
  const [localBusy, setLocalBusy] = useState(false)

  const [accountName, setAccountName] = useState<string | null>(null)

  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    const off = accountsApi.onMsmcProgress((text) => {
      if (alive.current) setStage(text)
    })
    return off
  }, [])

  const finish = (): void => {
    if (closing) return
    sfx.success()
    setClosing(true)

    window.setTimeout(() => useSettings.getState().set('onboarded', true), 480)
  }

  const startMicrosoft = async (): Promise<void> => {
    setMs('linking')
    setMsError('')
    setStage('')
    sfx.click()

    const res = await accountsApi.msmcLogin()
    if (!alive.current) return

    if (!res.ok) {
      setMsError(res.message)
      setMs('error')
      return
    }

    sfx.success()
    setAccountName(res.account.username)
    setMs('done')
    await refreshAccounts()
    window.setTimeout(() => {
      if (alive.current) setStep('setup')
    }, 1100)
  }

  const addLocal = async (): Promise<void> => {
    const name = nick.trim()
    if (!name) return
    setLocalBusy(true)

    const res = await accountsApi.addOffline(name)
    setLocalBusy(false)

    if (!res.ok) {
      setMsError(res.message)
      setMs('error')
      return
    }

    sfx.success()
    setAccountName(res.account.username)
    await refreshAccounts()
    setStep('setup')
  }

  const pickDir = async (): Promise<void> => {
    const dir = await dialogApi.pickDirectory()
    if (dir) setSetting('gameDir', dir)
  }

  const backToAccount = (): void => {

    if (ms === 'done') setMs('idle')
    setStep('account')
  }

  if (!booted || onboarded) return null

  const activeName =
    accountName ?? accounts.find((a) => a.id === activeId)?.username ?? null

  return (
    <AnimatePresence>
      {!closing && (
        <motion.div
          className="fixed inset-0 z-[400] overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03, filter: 'blur(8px)' }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >

          <div className="absolute inset-0 bg-black/[0.62]" />

          <div className="relative flex h-full items-center justify-center p-6">
            <motion.div
              className="panel relative w-full max-w-[600px] overflow-hidden"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.16 } }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >

              <CardSnow id="onboarding" />

              <div className="flex items-center justify-between px-5 pb-4 pt-4">
                <div className="flex items-center gap-2">
                  <LogoMark size={24} />
                  <span className="text-[14px] font-medium tracking-[-0.02em] text-[var(--text)]">
                    Aeterna
                  </span>
                </div>
                <span className="text-[12px] text-[var(--text-dim)]">{HEADERS[step]}</span>
              </div>

              {step !== 'welcome' && (
                <div className="relative mx-6 mt-4">
                  <div className="absolute left-0 right-0 top-[11px] h-[3px] rounded-full bg-white/8" />
                  <motion.div
                    className="absolute left-0 top-[11px] h-[3px] rounded-full"
                    style={{ background: 'var(--success)' }}
                    initial={false}
                    animate={{ width: `${(STEP_ORDER.indexOf(step) / 3) * 100}%` }}
                    transition={{ type: 'spring', stiffness: 160, damping: 22 }}
                  />
                  <div className="relative flex justify-between">
                    {STEP_ORDER.map((s, i) => {
                      const done = i < STEP_ORDER.indexOf(step)
                      const current = i === STEP_ORDER.indexOf(step)
                      return (
                        <motion.div
                          key={s}
                          animate={{ scale: current ? 1.14 : 1 }}
                          transition={{ type: 'spring', stiffness: 520, damping: 16 }}
                          className={clsx(
                            'grid size-[26px] place-items-center rounded-full text-[11px] font-semibold',
                            done
                              ? 'bg-[var(--success)] text-black'
                              : current
                                ? 'bg-white text-black'
                                : 'bg-white/8 text-[var(--text-mute)]'
                          )}
                        >
                          {done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                        </motion.div>
                      )
                    })}
                  </div>
                </div>
              )}


              <div className="max-h-[calc(100vh-220px)] overflow-y-auto">
                <AnimatePresence mode="wait">

                  {step === 'welcome' && (
                    <motion.div
                      key="welcome"
                      initial={{ opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -14 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="flex flex-col items-center px-9 pb-7 pt-6 text-center"
                    >
                      <div className="grid size-[64px] place-items-center rounded-[16px] bg-white/8 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)]">
                        <LogoMark size={38} />
                      </div>

                      <h1 className="mt-5 text-[26px] font-medium tracking-[-0.03em] text-[var(--text)]">{T('Добро пожаловать')}</h1>
                      <p className="mt-2 max-w-[46ch] text-[13px] leading-relaxed text-[var(--text-dim)]">{T('Настроим главное: аккаунт, папку игры и базовые параметры. Это займёт пару минут - остальное можно поменять позже в настройках.')}</p>

                      <div className="mt-6 w-full space-y-2 text-left">
                        <PlanRow n={1} title={T('Добавим аккаунт')} desc={T('Microsoft или локальный ник')} />
                        <PlanRow n={2} title={T('Основные параметры')} desc={T('Папка игры и память')} />
                        <PlanRow n={3} title={T('Готово к запуску')} desc={T('Проверим настройки и начнём')} />
                      </div>

                      <div className="mt-7 flex items-center justify-center gap-2.5">
                        <Button
                          variant="primary"
                          size="lg"
                          iconRight={<ArrowRight className="size-4" />}
                          onClick={() => setStep('account')}
                        >{T('Начать настройку')}</Button>
                        <Button variant="ghost" size="lg" onClick={finish}>{T('Начать без настройки')}</Button>
                      </div>
                    </motion.div>
                  )}


                  {step === 'account' && (
                    <motion.div
                      key="account"
                      initial={{ opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -14 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="px-7 pb-6 pt-1"
                    >
                      <div className="text-[12px] font-medium text-[var(--accent-2)]">{T('Шаг 1 - Аккаунт')}</div>
                      <h1 className="mt-1.5 text-[24px] font-medium tracking-[-0.03em] text-[var(--text)]">{T('Игровой профиль')}</h1>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-dim)]">{T('Выберите, от чьего имени запускать игру. Аккаунт можно добавить или сменить позже.')}</p>

                      <AnimatePresence mode="wait">
                        {ms === 'idle' && (
                          <motion.div
                            key="acc-idle"
                            initial={{ opacity: 0, x: 14 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.18 }}
                            className="mt-5 space-y-2.5"
                          >
                            <button
                              type="button"
                              onMouseEnter={() => sfx.hover()}
                              onClick={() => void startMicrosoft()}
                              className="flex w-full items-center gap-3.5 rounded-[14px] border border-[rgba(var(--accent-rgb),0.45)] bg-white/[0.04] p-3.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] transition-colors hover:bg-white/[0.07]"
                            >
                              <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-white/8 text-[var(--accent-2)]">
                                <KeyRound className="size-[18px]" />
                              </span>
                              <span className="min-w-0 grow">
                                <span className="block text-[14px] font-medium text-[var(--text)]">{T('Войти через Microsoft')}</span>
                                <span className="mt-0.5 block text-[11.5px] text-[var(--text-mute)]">{T('Для официальных серверов и профилей Minecraft')}</span>
                              </span>
                              <ArrowRight className="size-4 shrink-0 text-[var(--text-mute)]" />
                            </button>

                            <div className="rounded-[14px] border border-[var(--stroke)] bg-white/[0.03] p-3.5">
                              <div className="flex items-center gap-3.5">
                                <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-white/8 text-[var(--text-dim)]">
                                  <UserRound className="size-[18px]" />
                                </span>
                                <span className="min-w-0 grow">
                                  <span className="block text-[14px] font-medium text-[var(--text)]">{T('Локальный профиль')}</span>
                                  <span className="mt-0.5 block text-[11.5px] text-[var(--text-mute)]">{T('Для одиночной игры: серверы Microsoft не подключаются')}</span>
                                </span>
                              </div>
                              <div className="mt-3 flex items-center gap-2">
                                <Input
                                  value={nick}
                                  onChange={(e) => setNick(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') void addLocal()
                                  }}
                                  placeholder="Steve"
                                  maxLength={16}
                                  spellCheck={false}
                                  className="grow"
                                />
                                <Button
                                  variant="primary"
                                  loading={localBusy}
                                  disabled={!nick.trim()}
                                  onClick={() => void addLocal()}
                                >{T('Создать')}</Button>
                              </div>
                              <div className="mt-1.5 text-[11px] text-[var(--text-mute)]">{T('3-16 символов: латиница, цифры и подчёркивание')}</div>
                            </div>
                          </motion.div>
                        )}

                        {ms === 'linking' && (
                          <motion.div
                            key="acc-linking"
                            initial={{ opacity: 0, x: 14 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.18 }}
                            className="mt-6 flex flex-col items-center gap-4 pb-2 text-center"
                          >
                            <AuthAnimation state="waiting" />
                            <div>
                              <div className="text-[15px] font-medium text-[var(--text)]">{T('Войди в Microsoft')}</div>
                              <p className="mx-auto mt-1.5 max-w-[36ch] text-[12.5px] leading-relaxed text-[var(--text-dim)]">{T('Открылось отдельное окно со страницей входа. Окно закроется само, и мы продолжим.')}</p>
                              {stage && (
                                <p className="mx-auto mt-2 max-w-[36ch] text-[11.5px] text-[var(--text-mute)]">
                                  {stage}
                                </p>
                              )}
                            </div>
                          </motion.div>
                        )}

                        {ms === 'done' && (
                          <motion.div
                            key="acc-done"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.96 }}
                            transition={{ duration: 0.18 }}
                            className="mt-6 flex flex-col items-center gap-4 pb-2 text-center"
                          >
                            <AuthAnimation state="success" />
                            <div>
                              <div className="text-[15px] font-medium text-[var(--text)]">{T('Готово')}</div>
                              <p className="mx-auto mt-1.5 max-w-[34ch] text-[12.5px] leading-relaxed text-[var(--text-dim)]">
                                {accountName
                                  ? T('{accountName} - лицензия Minecraft активна', { accountName })
                                  : T('Аккаунт добавлен')}
                              </p>
                            </div>
                          </motion.div>
                        )}

                        {ms === 'error' && (
                          <motion.div
                            key="acc-error"
                            initial={{ opacity: 0, x: 14 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.18 }}
                            className="mt-5 space-y-2.5"
                          >
                            <div className="flex items-start gap-3 rounded-[12px] border border-[rgba(var(--danger-rgb),0.3)] bg-[rgba(var(--danger-rgb),0.08)] p-3.5">
                              <AlertTriangle className="mt-px size-4 shrink-0 text-[var(--danger)]" />
                              <div className="text-[12.5px] leading-relaxed text-[var(--danger)]">
                                {msError}
                              </div>
                            </div>

                            <div className="rounded-[12px] bg-white/4 p-3 text-[12px] leading-relaxed text-[var(--text-dim)]">{T('Нет лицензии или Microsoft недоступен - создай локальный профиль или продолжи без аккаунта.')}</div>

                            <div className="flex flex-wrap gap-2.5">
                              <Button
                                variant="soft"
                                icon={<UserRound className="size-4" />}
                                onClick={() => setMs('idle')}
                              >{T('Локальный профиль')}</Button>
                              <Button
                                variant="ghost"
                                onClick={() => {
                                  setMs('idle')
                                  setStep('setup')
                                }}
                              >{T('Продолжить без аккаунта')}</Button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="mt-5 flex items-center gap-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<ArrowLeft className="size-3.5" />}
                          onClick={() => setStep('welcome')}
                        >{T('Назад')}</Button>
                        {ms === 'idle' && !isDesktop && (
                          <span className="text-[11.5px] text-[var(--text-mute)]">{T('Вход Microsoft работает только в собранном приложении')}</span>
                        )}
                      </div>
                    </motion.div>
                  )}


                  {step === 'setup' && (
                    <motion.div
                      key="setup"
                      initial={{ opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -14 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="px-7 pb-6 pt-1"
                    >
                      <div className="text-[12px] font-medium text-[var(--accent-2)]">{T('Шаг 2 - Базовая настройка')}</div>
                      <h1 className="mt-1.5 text-[24px] font-medium tracking-[-0.03em] text-[var(--text)]">{T('Основные параметры')}</h1>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-dim)]">{T('Рекомендованные значения уже выбраны - можно просто сохранить.')}</p>


                      <div className="mt-5">
                        <div className="text-[13.5px] font-medium text-[var(--text)]">{T('Папка игры')}</div>
                        <div className="mt-0.5 text-[11.5px] text-[var(--text-mute)]">{T('Здесь будут храниться версии, моды и сохранения')}</div>
                        <div className="mt-2.5 flex items-center gap-2">
                          <span className="mono min-w-0 grow truncate rounded-[12px] bg-white/5 px-3.5 py-2.5 text-[12px] text-[var(--text-dim)]">
                            {gameDir}
                          </span>
                          <Button
                            variant="soft"
                            icon={<FolderOpen className="size-4" />}
                            onClick={() => void pickDir()}
                          >{T('Обзор')}</Button>
                        </div>
                      </div>


                      <div className="mt-3.5 rounded-[14px] border border-[var(--stroke)] bg-white/[0.03] px-4 py-3.5">
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-medium text-[var(--text)]">{T('Память для Minecraft')}</div>
                            <div className="mt-0.5 text-[11.5px] text-[var(--text-mute)]">{T('Если не уверены - оставьте автоматическую')}</div>
                          </div>
                          <span className="shrink-0 text-[15px] font-medium tabular-nums text-[var(--accent-2)]">
                            {ramAuto ? formatGb(plan.current) : formatGb(ram)}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-4">
                          <span className="text-[12px] text-[var(--text-dim)]">{T('Подбирать память автоматически')}</span>
                          <Toggle
                            checked={ramAuto}
                            onChange={(v) => setSetting('ramAuto', v)}
                            label={T('Авто')}
                          />
                        </div>

                        {!ramAuto && (
                          <div className="mt-3">
                            <Slider
                              value={Math.round(ram / 1024)}
                              min={1}
                              max={16}
                              step={1}
                              onChange={(v) => setSetting('ram', v * 1024)}
                              format={(v) => T('{v} ГБ', { v })}
                            />
                            <div className="mt-1.5 text-[11px] text-[var(--text-mute)]">{T('Рекомендация - {v}', { v: formatGb(plan.advised) })}</div>
                          </div>
                        )}
                      </div>


                      <div className="mt-3.5 rounded-[14px] border border-[var(--stroke)] bg-white/[0.03] px-4 py-1">
                        <OptRow
                          title={T('Снегопад')}
                          desc={T('Падающий снег за интерфейсом')}
                          checked={snow}
                          onChange={(v) => setSetting('snow', v)}
                        />
                        <div className="h-px bg-white/6" />
                        <OptRow
                          title={T('Звуки интерфейса')}
                          desc={T('Лёгкие стеклянные звуки при нажатиях')}
                          checked={sounds}
                          onChange={(v) => setSetting('sounds', v)}
                        />
                      </div>

                      <div className="mt-6 flex items-center justify-between">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<ArrowLeft className="size-3.5" />}
                          onClick={backToAccount}
                        >{T('Назад')}</Button>
                        <Button
                          variant="primary"
                          iconRight={<ArrowRight className="size-4" />}
                          onClick={() => setStep('done')}
                        >{T('Сохранить и продолжить')}</Button>
                      </div>
                    </motion.div>
                  )}


                  {step === 'done' && (
                    <motion.div
                      key="done"
                      initial={{ opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -14 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="flex flex-col items-center px-9 pb-7 pt-6 text-center"
                    >
                      <div
                        className="grid size-[56px] place-items-center rounded-[16px]"
                        style={{
                          background: 'rgba(var(--success-rgb),0.12)',
                          boxShadow: 'inset 0 0 0 1px rgba(var(--success-rgb),0.28)'
                        }}
                      >
                        <Check
                          className="size-7 text-[var(--success)]"
                          strokeWidth={2.4}
                        />
                      </div>

                      <h1 className="mt-5 text-[24px] font-medium tracking-[-0.03em] text-[var(--text)]">{T('Всё готово к запуску')}</h1>
                      <p className="mt-2 max-w-[44ch] text-[13px] leading-relaxed text-[var(--text-dim)]">
                        {activeName
                          ? T('Аккаунт добавлен, параметры сохранены. Дальше - сборки, моды и база знаний: всё под рукой.')
                          : T('Параметры сохранены. Аккаунт можно добавить позже в разделе «Аккаунты».')}
                      </p>

                      <div className="mt-5 w-full space-y-0.5 rounded-[14px] border border-[var(--stroke)] bg-white/[0.03] p-2 text-left">
                        <SumRow
                          icon={<UserRound />}
                          label={T('Аккаунт')}
                          value={activeName ?? T('не выбран - можно добавить позже')}
                        />
                        <SumRow icon={<FolderOpen />} label={T('Папка')} value={gameDir} />
                        <SumRow
                          icon={<MemoryStick />}
                          label={T('Память')}
                          value={
                            ramAuto
                              ? T('{v} - автоматически', { v: formatGb(plan.current) })
                              : formatGb(ram)
                          }
                        />
                      </div>

                      <Button
                        variant="primary"
                        size="lg"
                        className="mt-6"
                        iconRight={<ArrowRight className="size-4" />}
                        onClick={finish}
                      >{T('Открыть лаунчер')}</Button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>


              {step !== 'welcome' && (
                <div className="flex items-center justify-between border-t border-[var(--stroke)] px-5 py-3 text-[11.5px] text-[var(--text-mute)]">
                  <span>{T('Всё это доступно в настройках позже')}</span>
                  <span className="tabular-nums">{STEP_ORDER.indexOf(step)} / 3</span>
                </div>
              )}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}




function PlanRow({ n, title, desc }: { n: number; title: string; desc: string }): JSX.Element {
  return (
    <div className="flex items-center gap-3.5 rounded-[14px] border border-[var(--stroke)] bg-white/[0.03] px-4 py-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-[9px] bg-white/8 text-[12.5px] font-medium tabular-nums text-[var(--text-dim)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]">
        {n}
      </span>
      <span className="min-w-0">
        <span className="block text-[13.5px] font-medium text-[var(--text)]">{title}</span>
        <span className="block text-[11.5px] text-[var(--text-mute)]">{desc}</span>
      </span>
    </div>
  )
}


function OptRow({
  title,
  desc,
  checked,
  onChange
}: {
  title: string
  desc: string
  checked: boolean
  onChange: (v: boolean) => void
}): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium text-[var(--text)]">{title}</div>
        <div className="mt-0.5 text-[11.5px] text-[var(--text-mute)]">{desc}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} label={title} />
    </div>
  )
}


function SumRow({
  icon,
  label,
  value
}: {
  icon: ReactNode
  label: string
  value: string
}): JSX.Element {
  return (
    <div className="flex items-center gap-3 px-2.5 py-2">
      <span className="grid size-7 shrink-0 place-items-center rounded-[9px] bg-white/6 text-[var(--accent-2)] [&>svg]:size-[15px]">
        {icon}
      </span>
      <span className="w-[70px] shrink-0 text-[12px] text-[var(--text-mute)]">{label}</span>
      <span className="mono min-w-0 grow truncate text-[12px] text-[var(--text-dim)]">{value}</span>
    </div>
  )
}
