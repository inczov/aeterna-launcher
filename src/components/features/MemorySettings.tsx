import { useEffect, useState } from 'react'
import { Activity, Cpu, Gauge, TriangleAlert } from 'lucide-react'
import { Row, Slider, Toggle } from '@/components/ui/Controls'
import { appApi } from '@/lib/api'
import { formatBytes, formatGb } from '@/lib/memory'
import { useRamPlan } from '@/lib/useRamPlan'
import { useT } from '@/lib/i18n'
import type { AppInfo } from '../../../electron/preload/index'
import type { Settings } from '@/store/settings'

export function MemorySettings({
  ram,
  ramAuto,
  set
}: {
  ram: number
  ramAuto: boolean
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void
}): JSX.Element {
  const t = useT()
  const [info, setInfo] = useState<AppInfo | null>(null)
  const plan = useRamPlan()

  useEffect(() => {
    void appApi.info().then(setInfo)
  }, [])

  const { mods, advised, current } = plan

  const tooLow = !ramAuto && ram < advised * 0.75

  return (
    <>
      <Row
        title={t('memory.auto')}
        description={t('memory.autoDesc', {
          build: plan.buildName ? t('memory.autoBuild', { name: plan.buildName }) : '',
          ram: formatGb(current)
        })}
      >
        <Toggle checked={ramAuto} onChange={(v) => set('ramAuto', v)} label={t('memory.autoToggle')} />
      </Row>

      {!ramAuto && (
        <Row title={t('memory.ram')} description={t('memory.ramDesc')}>
          <div className="flex flex-col items-end gap-1.5">
            <Slider
              value={Math.round(ram / 1024)}
              min={1}
              max={16}
              step={1}
              onChange={(v) => set('ram', v * 1024)}
              format={(v) => `${v} ${t('memory.gb')}`}
              className="w-[220px]"
            />
            <span className="text-[11px] text-[var(--text-mute)]">
              {t('memory.advised', { ram: formatGb(advised) })}
            </span>
          </div>
        </Row>
      )}

      {tooLow && (
        <div className="mb-3 flex items-start gap-2.5 rounded-[12px] border border-[rgba(var(--warn-rgb),0.28)] bg-[rgba(var(--warn-rgb),0.09)] px-3.5 py-2.5 text-[12.5px] text-[var(--warn)]">
          <TriangleAlert className="mt-px size-4 shrink-0" />
          <span>
            {t('memory.warn', {
              ram: formatGb(ram),
              mods,
              advised: formatGb(advised)
            })}
          </span>
        </div>
      )}

      {info && (
        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Fact
            icon={<Gauge className="size-4" />}
            label={t('memory.system')}
            value={formatBytes(info.totalMem)}
            hint={t('memory.free', { size: formatBytes(info.freeMem) })}
          />
          <Fact
            icon={<Activity className="size-4" />}
            label={t('memory.launcher')}
            value={formatBytes(info.launcherMem)}
            hint={t('memory.launcherHint')}
          />
          <Fact
            icon={<Cpu className="size-4" />}
            label={t('memory.game')}
            value={formatGb(current)}
            hint={ramAuto ? t('memory.autoPicked') : t('memory.manual')}
          />
        </div>
      )}
    </>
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
  hint: string
}): JSX.Element {
  return (
    <div className="rounded-[12px] border border-[var(--stroke)] bg-white/[0.02] px-3.5 py-3">
      <div className="flex items-center gap-2 text-[11.5px] text-[var(--text-mute)]">
        <span className="text-[var(--accent-2)]">{icon}</span>
        {label}
      </div>
      <div className="mt-1 text-[16px] font-medium tabular-nums tracking-[-0.02em] text-[var(--text)]">
        {value}
      </div>
      <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-mute)]">{hint}</div>
    </div>
  )
}
