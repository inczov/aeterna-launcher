import { useMemo } from 'react'
import { EMPTY_BUILD } from '@/store/stats'
import { useActiveInstance } from '@/store/instances'
import type { Build } from '@/types'

import { T, locale } from '@/lib/t'
export function useCurrentBuild(): Build {

  const instance = useActiveInstance()

  return useMemo(() => {
    if (!instance) return EMPTY_BUILD

    return {
      id: instance.id,
      name: instance.name,
      author: instance.modpack ? 'Modrinth' : 'Aeterna',
      loader: instance.loader,
      mcVersion: instance.versionId || '-',
      mods: instance.mods,
      downloads: null,
      follows: null,
      updatedAt: new Date(instance.createdAt).toLocaleDateString(locale()),
      description: instance.modpack
        ? T('Сборка с Modrinth: {mods} модов. Лежит в отдельной папке instances/{id} и не мешает другим сборкам.', { mods: instance.mods, id: instance.id })
        : T('Своя сборка игрока: отдельная папка в instances, своя версия Minecraft и свои моды.'),
      tags: [],
      accent: ['#ffffff', '#808080'],
      iconSeed: 0,
      iconUrl: instance.iconUrl,
      iconBg: instance.iconBg,
      iconSymbol: instance.iconSymbol,
      installed: instance.installed,
      favourite: false,
      live: true
    } satisfies Build
  }, [instance])
}
