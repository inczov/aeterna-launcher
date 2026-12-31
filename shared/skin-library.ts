

export const SKIN_LIBRARY_PAGE_SIZE = 12


export type SkinGroup = 'mojang' | 'youtube' | 'hermit' | 'dreamsmp'

export const SKIN_GROUPS: { id: SkinGroup; label: string }[] = [
  { id: 'mojang', label: 'Mojang' },
  { id: 'youtube', label: 'Ютуберы' },
  { id: 'hermit', label: 'Hermitcraft' },
  { id: 'dreamsmp', label: 'Dream SMP' }
]

const group = (id: SkinGroup, nicks: string[]): { nick: string; group: SkinGroup }[] =>
  nicks.map((nick) => ({ nick, group: id }))


export const SKIN_LIBRARY: { nick: string; group: SkinGroup }[] = [
  ...group('mojang', ['Notch', 'jeb_', 'Grumm', 'Dinnerbone']),
  ...group('youtube', [
    'EeOneGuy',
    'Lololoshka',
    'MrFinland',
    'Technoblade',
    'TechnoDad',
    'CaptainSparklez',
    'DanTDM',
    'stampylongnose',
    'AntVenom',
    'BajanCanadian',
    'SkyDoesMinecraft',
    'fruitberries'
  ]),
  ...group('hermit', [
    'Grian',
    'Mumbo',
    'xisumavoid',
    'ImpulseSV',
    'TangoTek',
    'Zedaph',
    'Docm77',
    'Keralis',
    'cubfan135',
    'falsesymmetry',
    'EthosLab',
    'VintageBeef',
    'Welsknight',
    'Hypetal',
    'GeminiTay',
    'PearlescentMoon',
    'Skizzleman',
    'fWhip',
    'Pixlriffs'
  ]),
  ...group('dreamsmp', [
    'Dream',
    'GeorgeNotFound',
    'Sapnap',
    'BadBoyHalo',
    'Skeppy',
    'TommyInnit',
    'Tubbo',
    'Ranboo',
    'Philza',
    'WilburSoot',
    'Quackity',
    'KarlJacobs',
    'Purpled',
    'Punz',
    'Nihachu',
    'JackManifoldTV',
    'Antfrost',
    'awesamdude',
    'CaptainPuffy',
    'Eret',
    'LDShadowLady',
    'SmallishBeans',
    'SolidarityGaming',
    'Seapeekay',
    'MythicalSausage'
  ])
]


export const SKIN_LIBRARY_NICKS: string[] = SKIN_LIBRARY.map((e) => e.nick)
