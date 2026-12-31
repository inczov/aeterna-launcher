import { useEffect, useState } from 'react'
import { appApi } from '@/lib/api'
import { effectiveRam, recommendedRam } from '@/lib/memory'
import { useSettings } from '@/store/settings'
import { useCurrentBuild } from '@/lib/useCurrentBuild'

export interface RamPlan {

  mods: number

  totalMem: number

  advised: number

  current: number

  buildName: string
}

export function useRamPlan(): RamPlan {
  const ram = useSettings((s) => s.ram)
  const ramAuto = useSettings((s) => s.ramAuto)
  const build = useCurrentBuild()
  const [totalMem, setTotalMem] = useState(0)

  useEffect(() => {
    let alive = true
    void appApi.info().then((info) => {
      if (alive) setTotalMem(info.totalMem)
    })
    return () => {
      alive = false
    }
  }, [])

  const mods = build.mods ?? 0
  const advised = recommendedRam(mods, totalMem)
  const current = effectiveRam(ramAuto, ram, mods, totalMem)

  return { mods, totalMem, advised, current, buildName: build.name }
}
