import { type IconValue } from '@shared/instance-icon'
import { useState } from 'react'
import minecraft from '../../../resources/minecraft-icon.png'

export const symbols = [
  'minecraft', ...'tech magic survival space adventure farm horror sea pirate miner rpg skyblock'.split(' ').map(id => 'worm-' + id),
  ...'garden magic miner space tech orange'.split(' ').map(id => 'folder_' + id + '_icon')
]
export const backgrounds = [
  ...'amber blue green indigo orange pink purple red teal graphite'.split(' ').map(id => 'bg-' + id),
  ...'garden magic miner space tech slate'.split(' ').map(id => 'folder_' + id + '_background')
]
export const iconAsset = (id: string) => id === 'minecraft' ? minecraft : './icons/' + id + '.png'

export function InstanceIcon({ build, size = 46 }: { build: IconValue; size?: number }) {
  const [broken, setBroken] = useState<string>()
  const { iconUrl, iconSymbol, iconBg } = build
  const source = iconUrl || (iconSymbol && symbols.includes(iconSymbol) ? iconAsset(iconSymbol) : minecraft)
  const src = broken === source ? minecraft : source
  const background = iconBg && backgrounds.includes(iconBg) ? iconAsset(iconBg) : null
  return (
    <span className="relative grid shrink-0 place-items-center overflow-hidden" style={{
      width: size, height: size, borderRadius: Math.round(size * .24),
      background: background ? 'url("' + background + '") center/cover' : 'var(--panel-fill)',
      boxShadow: 'inset 0 0 0 1px var(--stroke)'
    }}>
      <img src={src} alt="" draggable={false} onError={() => setBroken(source)}
        className={iconUrl && src !== minecraft ? 'size-full object-cover' : 'size-[78%] object-contain'} />
    </span>
  )
}
