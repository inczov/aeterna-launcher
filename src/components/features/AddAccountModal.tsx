import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  KeyRound,
  RefreshCw,
  Settings as SettingsIcon,
  UserRound
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { AuthAnimation } from '@/components/features/AuthAnimation'
import { useAccounts } from '@/store/accounts'
import { useUi } from '@/store/ui'
import { accountsApi, isDesktop } from '@/lib/api'
import { sfx } from '@/lib/sound'
import type { AuthErrorCode } from '../../../electron/preload/index'

import { T } from '@/lib/t'
type View = 'microsoft' | 'options' | 'local'
type Step = 'idle' | 'linking' | 'verifying' | 'done' | 'error'

const NEEDS_CLIENT_ID: AuthErrorCode[] = ['CLIENT_ID_MISSING', 'CLIENT_ID_INVALID']

export function AddAccountModal({
  open,
  onClose,
  initialView = 'microsoft'
}: {
  open: boolean
  onClose: () => void

  initialView?: View
}): JSX.Element {
  const refreshAccounts = useAccounts((s) => s.refresh)
  const toast = useUi((s) => s.toast)
  const go = useUi((s) => s.go)

  const [view, setView] = useState<View>(initialView)
  const [nick, setNick] = useState('')
  const [step, setStep] = useState<Step>('idle')
  const [error, setError] = useState('')
  const [errorCode, setErrorCode] = useState<AuthErrorCode | null>(null)
  const [addingLocal, setAddingLocal] = useState(false)

  const [addedName, setAddedName] = useState('')

  const [stage, setStage] = useState('')

  const alive = useRef(true)

  useEffect(() => {
    if (open) setView(initialView)
  }, [open, initialView])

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

  const reset = (): void => {
    setStep('idle')
    setError('')
    setErrorCode(null)
    setNick('')
    setAddedName('')
    setStage('')
    setView('microsoft')
  }

  useEffect(() => {
    if (!open) {
      const t = window.setTimeout(reset, 240)
      return () => window.clearTimeout(t)
    }
    return
  }, [open])

  const addLocal = async (): Promise<void> => {
    const name = nick.trim()
    if (!name) return
    setAddingLocal(true)
    const result = await accountsApi.addOffline(name)
    setAddingLocal(false)

    if (!result.ok) {
      setError(result.message)
      setStep('error')
      return
    }

    sfx.success()
    await refreshAccounts()
    toast({
      tone: 'success',
      title: T('Локальный аккаунт добавлен'),
      description: T('{username} - работает на серверах с offline-mode', { username: result.account.username })
    })
    window.setTimeout(onClose, 600)
  }




  const startMicrosoft = async (): Promise<void> => {
    setStep('linking')
    setError('')
    setErrorCode(null)
    sfx.click()

    const res = await accountsApi.msmcLogin()

    if (!alive.current) return

    if (!res.ok) {
      setError(res.message)
      setErrorCode(res.code)
      setStep('error')
      return
    }

    sfx.success()
    setAddedName(res.account.username)
    setStep('verifying')
    await refreshAccounts()
    setStep('done')
    toast({
      tone: 'success',
      title: T('Аккаунт добавлен'),
      description: T('{username} - лицензия Minecraft активна', { username: res.account.username })
    })
    window.setTimeout(onClose, 1400)
  }

  const needClientId = errorCode !== null && NEEDS_CLIENT_ID.includes(errorCode)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        view === 'local'
          ? T('Локальный аккаунт')
          : view === 'options'
            ? T('Параметры входа')
            : T('Вход в аккаунт')
      }
      width={460}
    >
      <div className="px-6 pb-6">
        <AnimatePresence mode="wait">

          {view === 'microsoft' && step === 'idle' && (
            <motion.div
              key="ms-idle"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-4 pt-1"
            >
              <div>
                <div className="text-[20px] font-medium tracking-[-0.03em] text-[var(--text)]">{T('Вход в аккаунт Microsoft')}</div>
                <div className="mt-1 text-[12.5px] leading-relaxed text-[var(--text-dim)]">{T('Нажми «Войти» - Microsoft выдаст код подтверждения. Введи его на microsoft.com/link, и Aeterna сама дождётся входа. Пароль вводит Microsoft, Aeterna его не видит.')}</div>
              </div>

              <Button
                variant="primary"
                size="lg"
                className="w-full"
                icon={<KeyRound className="size-4" />}
                onClick={() => void startMicrosoft()}
              >{T('Войти')}</Button>

              {!isDesktop && (
                <div className="rounded-[12px] border border-[rgba(var(--danger-rgb),0.3)] bg-[rgba(var(--danger-rgb),0.08)] p-3 text-[12px] text-[var(--danger)]">{T('Вход Microsoft работает только в собранном приложении Aeterna.')}</div>
              )}


              <button
                type="button"
                onMouseEnter={() => sfx.hover()}
                onClick={() => {
                  setView('options')
                  sfx.click()
                }}
                className="flex items-center gap-2 rounded-[12px] border border-[var(--stroke)] bg-white/[0.03] px-3.5 py-2.5 text-left text-[12.5px] text-[var(--text-dim)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text)]"
              >
                <SettingsIcon className="size-4 shrink-0" />{T('Параметры входа')}</button>
            </motion.div>
          )}


          {view === 'options' && step === 'idle' && (
            <motion.div
              key="ms-options"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-3"
            >
              <button
                type="button"
                onMouseEnter={() => sfx.hover()}
                onClick={() => {
                  setView('microsoft')
                  sfx.click()
                }}
                className="flex w-fit items-center gap-1.5 text-[12px] text-[var(--text-mute)] transition-colors hover:text-[var(--text-dim)]"
              >
                <ArrowLeft className="size-3.5" />{T('Назад')}</button>

              <div className="text-[15px] font-medium text-[var(--text)]">{T('Другие способы')}</div>

              <div className="rounded-[12px] bg-white/4 p-3.5">
                <div className="mb-1.5 text-[13px] font-medium text-[var(--text)]">{T('Вход по лицензии Microsoft')}</div>
                <p className="text-[12px] leading-relaxed text-[var(--text-dim)]">{T('Уже настроен: лаунчер просит у Microsoft код входа и ждёт, пока вы введёте его на странице. Своё приложение в Azure не нужно.')}</p>
              </div>

              <button
                type="button"
                onMouseEnter={() => sfx.hover()}
                onClick={() => {
                  setView('local')
                  sfx.click()
                }}
                className="flex items-center gap-3 rounded-[12px] border border-[var(--stroke)] bg-white/[0.03] p-3.5 text-left transition-colors hover:bg-white/[0.06]"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-white/6 text-[var(--text-dim)]">
                  <UserRound className="size-4" />
                </span>
                <span className="min-w-0 grow">
                  <span className="block text-[13px] font-medium text-[var(--text)]">{T('Локальный аккаунт')}</span>
                  <span className="mt-0.5 block text-[11.5px] text-[var(--text-mute)]">{T('Только ник: заходит на серверы без проверки лицензии')}</span>
                </span>
              </button>
            </motion.div>
          )}


          {view === 'microsoft' && step === 'linking' && (
            <motion.div
              key="ms-linking"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col items-center gap-4 pt-4 text-center"
            >
              <AuthAnimation state="waiting" />

              <div>
                <div className="text-[15px] font-medium text-[var(--text)]">{T('Войди в Microsoft')}</div>
                <p className="mx-auto mt-1.5 max-w-[34ch] text-[12.5px] leading-relaxed text-[var(--text-dim)]">{T('Открылось отдельное окно со страницей входа. Введи там логин и пароль - окно закроется само, и мы продолжим.')}</p>
                {stage && (
                  <p className="mx-auto mt-2 max-w-[34ch] text-[11.5px] text-[var(--text-mute)]">
                    {stage}
                  </p>
                )}
              </div>
            </motion.div>
          )}


          {view === 'microsoft' && (step === 'verifying' || step === 'done') && (
            <motion.div
              key="ms-done"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="flex flex-col items-center gap-4 pt-4 text-center"
            >
              <AuthAnimation state="success" />

              <div>
                <div className="text-[15px] font-medium text-[var(--text)]">
                  {step === 'verifying' ? T('Проверяем лицензию…') : T('Готово')}
                </div>
                <p className="mx-auto mt-1.5 max-w-[32ch] text-[12.5px] leading-relaxed text-[var(--text-dim)]">
                  {step === 'verifying'
                    ? T('Получаем токены Xbox Live и Minecraft')
                    : addedName
                      ? T('{addedName} - лицензия Minecraft активна', { addedName })
                      : T('Аккаунт добавлен')}
                </p>
              </div>
            </motion.div>
          )}


          {view === 'local' && step !== 'error' && (
            <motion.div
              key="local"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-3.5"
            >
              <button
                type="button"
                onMouseEnter={() => sfx.hover()}
                onClick={() => {
                  setView('options')
                  sfx.click()
                }}
                className="flex w-fit items-center gap-1.5 text-[12px] text-[var(--text-mute)] transition-colors hover:text-[var(--text-dim)]"
              >
                <ArrowLeft className="size-3.5" />{T('Назад к параметрам входа')}</button>

              <div className="rounded-[12px] bg-white/4 p-3.5">
                <div className="mb-1.5 text-[13px] font-medium text-[var(--text)]">{T('Локальный аккаунт')}</div>
                <p className="text-[12px] leading-relaxed text-[var(--text-dim)]">{T('Заходишь на серверы, где не проверяется лицензия (online-mode выключен) - например, на свой сервер или обычные «безлицензионные». Ник и всё: без Microsoft, без интернета, заходит мгновенно.')}</p>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-dim)]">{T('Ник игрока')}</label>
                <input
                  value={nick}
                  onChange={(e) => setNick(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void addLocal()
                  }}
                  placeholder="Steve"
                  maxLength={16}
                  spellCheck={false}
                  className="h-10 w-full rounded-[12px] bg-white/5 px-3.5 text-[13px] text-[var(--text)] outline-none transition-colors placeholder:text-[var(--text-mute)] focus:bg-white/8 focus:shadow-[0_0_0_1px_rgba(var(--accent-rgb),0.5)]"
                />
                <div className="mt-1.5 text-[11.5px] text-[var(--text-mute)]">{T('3-16 символов: латиница, цифры и подчёркивание')}</div>
              </div>

              <div className="flex justify-end gap-2.5 pt-1">
                <Button variant="ghost" onClick={onClose}>{T('Отмена')}</Button>
                <Button
                  variant="primary"
                  loading={addingLocal}
                  disabled={!nick.trim()}
                  onClick={() => void addLocal()}
                >{T('Добавить')}</Button>
              </div>
            </motion.div>
          )}


          {step === 'error' && (
            <motion.div
              key="error"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="flex flex-col gap-3.5"
            >
              <div className="flex items-start gap-3 rounded-[12px] border border-[rgba(var(--danger-rgb),0.3)] bg-[rgba(var(--danger-rgb),0.08)] p-4">
                <AlertTriangle className="mt-px size-4 shrink-0 text-[var(--danger)]" />
                <div className="text-[12.5px] leading-relaxed text-[var(--danger)]">{error}</div>
              </div>

              <div className="rounded-[12px] bg-white/4 p-3.5 text-[12px] leading-relaxed text-[var(--text-dim)]">{T('Если Microsoft недоступен или нет лицензии - добавь локальный аккаунт. Он заходит на серверы без проверки лицензии без всяких входов.')}</div>

              <div className="flex flex-wrap justify-end gap-2.5">
                {needClientId && (
                  <Button
                    variant="soft"
                    icon={<SettingsIcon className="size-4" />}
                    onClick={() => {
                      onClose()
                      go('settings')
                    }}
                  >{T('Настройки входа')}</Button>
                )}
                <Button
                  variant="ghost"
                  icon={<RefreshCw className="size-4" />}
                  onClick={() => setStep('idle')}
                >{T('Попробовать снова')}</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  )
}
