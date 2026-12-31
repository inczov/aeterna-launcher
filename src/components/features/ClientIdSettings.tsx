import { CheckCircle2, Lock } from 'lucide-react'
import { Row } from '@/components/ui/Controls'
import { useT } from '@/lib/i18n'

export function ClientIdSettings(): JSX.Element {
  const t = useT()
  return (
    <>
      <div className="px-5 pb-4 pt-5">
        <div className="h2">{t('auth.title')}</div>
        <div className="mt-0.5 text-[12px] text-[var(--text-mute)]">{t('auth.subtitle')}</div>
      </div>

      <div className="px-5 pb-5">
        <div className="flex items-start gap-3 rounded-[12px] border border-[rgba(var(--success-rgb),0.25)] bg-[rgba(var(--success-rgb),0.07)] p-3.5">
          <CheckCircle2 className="mt-px size-4 shrink-0 text-[var(--success)]" />
          <div className="text-[12.5px] leading-relaxed text-[var(--text-dim)]">
            <div className="font-medium text-[var(--text)]">{t('auth.configured')}</div>
            <div className="mt-0.5 text-[var(--text-mute)]">{t('auth.configuredDesc')}</div>
          </div>
        </div>
      </div>

      <div className="divider" />

      <Row title={t('auth.encryption')} description={t('auth.encryptionDesc')}>
        <span className="flex items-center gap-1.5 text-[12px] text-[var(--success)]">
          <Lock className="size-3.5" />
          {t('auth.alwaysOn')}
        </span>
      </Row>
    </>
  )
}
