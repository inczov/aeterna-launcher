import { type IconValue } from '@shared/instance-icon'
import {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles/global.css'
import './styles/landing.css'
import {ThemeSettings} from './components/features/ThemeSettings'
import { BarChart3, Box, Check, ChevronDown, Download, Github, Palette, Send } from 'lucide-react'
import { InstanceIcon } from './components/common/InstanceIcon'
import { palettes } from './lib/themes'
import {IconPicker} from './components/features/IconPicker'
import {useTheme} from './useTheme'
import {useSettings} from './store/settings'
import {version} from '../package.json'
import { LogoMark } from './components/Logo'

import {Stats} from './pages/Stats'
import {summarize} from '@shared/playtime'

const demo = summarize(Array.from({length:365},(_,i)=>{
  const d = new Date()
  d.setDate(d.getDate()-i)
  d.setHours(12+i%9,0,0,0)
  return {id:String(i%3),name:['Sky Islands','Wild Woods','Magic World'][i%3],
    start:+d,end:+d+((i*71+83)%197+9)*60000}
}).filter((_,i)=>i%5!==1 && i%4!==2))

const repo = 'https://github.com/inczov/aeterna-launcher'
const download = repo + '/releases/download/v' + version + '/Aeterna-Setup-' + version + '.exe'
const tabs = [
  { id: 'builds', label: 'Сборки', icon: Box },
  { id: 'themes', label: 'Оформление', icon: Palette },
  { id: 'statistics', label: 'Статистика', icon: BarChart3 }
]
const packs = [
  ['Выживание', 'Vanilla', '1.21.11'],
  ['Sky Islands', 'Fabric', '1.21.4'],
  ['Magic World', 'NeoForge', '1.21.1']
]
const faq = [
  ['Нужна ли подписка?', 'Лаунчер бесплатный. Для скачивания не нужно регистрироваться на сайте.'],
  ['Как войти в игру?', 'Добавьте аккаунт Microsoft или создайте локальный профиль для одиночной игры. Для переключения между профилями откройте меню аккаунта.'],
  ['Как установить моды?', 'Создайте сборку, выберите версию Minecraft и загрузчик. В разделе «Установка модов» откройте каталог Modrinth. Можно выбрать отдельные моды или готовый модпак.'],
  ['Где хранятся сборки и статистика?', 'На вашем компьютере. У каждой сборки своя папка в instances. Время в игре и историю сессий можно посмотреть в разделе «Статистика».'],
  ['Какие системы поддерживаются?', 'Сейчас доступна версия для Windows x64. Лаунчер сам подбирает и устанавливает Java.'],
  ['Как обновиться?', 'Откройте «Обновления» в боковом меню. Там можно проверить версию, посмотреть изменения и установить обновление.'],
  ['Что видно в Discord?', 'Если включить Rich Presence, во время игры Discord покажет Minecraft и ссылку на Aeterna Launcher.'],
  ['Правовая информация', 'Aeterna Launcher — независимый проект. Он не связан с Mojang Studios или Microsoft Corporation и не поддерживается ими. Minecraft и другие товарные знаки принадлежат их правообладателям.']
]

if (!localStorage.getItem('aeterna.settings')) {
  useSettings.setState({ theme: 'amoled', accentColor: palettes.amoled.accent })
}

function currentTab() {
  const id = location.hash.slice(1)
  return tabs.find(tab => tab.id === id)?.id ?? 'builds'
}

function Landing() {
  useTheme()
  const [tab, setTab] = useState(currentTab)
  const [active, setActive] = useState(0)
  const [icons, setIcons] = useState<IconValue[]>([
    {}, { iconSymbol: 'worm-skyblock', iconBg: 'bg-blue' }, { iconSymbol: 'worm-magic', iconBg: 'bg-purple' }
  ])
  useEffect(() => {
    const change = () => setTab(currentTab())
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])

  return <div className="landing">
    <div className="theme-scene fixed inset-0 -z-10" />
    <header className="site-bar">
      <a className="brand" href="#top"><span><LogoMark size={22} /></span>Aeterna</a>
      <a href="#faq">Вопросы</a>
      <a href="https://t.me/aeternaserver" aria-label="Telegram"><Send size={17} /></a>
      <a href={repo} aria-label="GitHub"><Github size={18} /></a>
    </header>
    <main>
      <section className="site-hero">
        <div>
          <h1>Aeterna Launcher</h1>
          <p>Лаунчер для Minecraft Java Edition. Создавайте сборки, устанавливайте моды из Modrinth и следите за временем в игре.</p>
        </div>
        <div className="site-install">
          <a className="btn-primary" href={download}><Download size={18} />Скачать для Windows</a>
          <a href={repo + '/releases/tag/v' + version}>Версия {version} · Windows x64</a>
        </div>
      </section>

      <section className="site-window" aria-label="Интерактивный пример лаунчера" id="features">
        <div className="window-title glass-chrome"><i aria-hidden />Aeterna</div>
        <div className="window-body">
          <nav className="glass-chrome" aria-label="Разделы лаунчера">
            {tabs.map(({ id, label, icon: Icon }) =>
              <a key={id} href={'#' + id} className={tab === id ? 'nav-selection' : ''}
                aria-current={tab === id ? 'page' : undefined}><Icon size={18} />{label}</a>
            )}
          </nav>
          <div className="window-content">
            {tab === 'builds' && <>
              <h2 className="h1">Сборки</h2>
              <p>Выберите сборку и попробуйте изменить её иконку.</p>
              <div className="site-builds">
                <div className="site-packs">
                  {packs.map(([name, loader, mc], i) =>
                    <button className="card card-hover" key={name} aria-pressed={i === active} onClick={() => setActive(i)}>
                      <InstanceIcon build={icons[i]} size={42} />
                      <span>{name}<small>{loader} · {mc}</small></span>
                      {i === active && <Check size={16} />}
                    </button>
                  )}
                </div>
                <div className="panel site-editor">
                  <IconPicker key={active} expanded value={icons[active]}
                    onChange={icon => setIcons(prev => prev.map((item, i) => i === active ? icon : item))} />
                </div>
              </div>
            </>}
            {tab === 'themes' && <>
              <h2 className="h1">Оформление</h2>
              <p>Выбранная тема и акцент сразу применятся ко всей странице.</p>
              <div className="panel site-themes"><ThemeSettings showLayout={false} /></div>
            </>}
            {tab === 'statistics' && <div className="site-stats">
              <p>Пример статистики на вымышленных данных</p>
              <Stats data={demo} />
            </div>}
          </div>
        </div>
      </section>

      <section id="faq" className="site-questions">
        <div>
          <h2 className="h1">Частые вопросы</h2>
          <a href="mailto:support@aeterna.fun">support@aeterna.fun</a>
        </div>
        <div>{faq.map(([question, answer]) => <details key={question}>
          <summary>{question}<ChevronDown size={16} /></summary>
          <p>{answer}</p>
        </details>)}</div>
      </section>
    </main>
    <footer className="site-bar">
      <span>© Aeterna</span>
      <a href="/terms.html">Соглашение</a>
      <a href="/privacy.html">Конфиденциальность</a>
      <a href="https://www.tiktok.com/@server.aeterna">TikTok</a>
    </footer>
  </div>
}

createRoot(document.getElementById('root')!).render(<Landing />)
