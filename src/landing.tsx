import {useState, useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles/global.css'
import './styles/landing.css'
import {ThemeSettings} from './components/features/ThemeSettings'
import {Migration} from './components/features/Migration'
import {IconPicker} from './components/features/IconPicker'
import {useTheme} from './useTheme'
import {useSettings} from './store/settings'
import {version} from '../package.json'
import logo from '../build/icon.png'

import {Stats} from './pages/Stats'
import {summarize} from '@shared/playtime'

const demo = summarize(Array.from({length:365},(_,i)=>{
  const d = new Date()
  d.setDate(d.getDate()-i)
  d.setHours(12+i%9,0,0,0)
  return {id:String(i%3),name:['Sky Islands','Wild Woods','Magic World'][i%3],
    start:+d,end:+d+((i*71+83)%197+9)*60000}
}).filter((_,i)=>i%5!==1 && i%4!==2))

const embedded = window.parent !== window
const faq = [
  ['Нужна ли подписка?', 'Нет, подписка больше не нужна. Скачай установщик и пользуйся.'],
  ['Поддерживаются ли пиратские серверы?', 'Да. Скины и плащи работают и на лицензии, и на пиратке, а игроки обоих типов видят их друг у друга. Это работает даже на пиратских серверах и по локальной сети.'],
  ['Сколько аккаунтов можно использовать?', 'В лаунчере можно добавить несколько аккаунтов, и Microsoft, и пиратку, и быстро переключаться между ними.'],
  ['Где скачать лаунчер?', 'Прямо на этой странице: нажми «Скачать» и выбери свою систему. Нужен бесплатный аккаунт сайта: если ты не вошёл, кнопка предложит войти или зарегистрироваться, и скачивание начнётся само.'],
  ['Что такое ОБТ?', 'Открытое бета-тестирование. Лаунчер уже работает и им можно пользоваться, но он продолжает дорабатываться.'],
  ['Есть ли версия для Mac и Linux?', 'Лаунчер для Linux и macOS пока в бета-версии. Доступность сборок указана в окне скачивания.'],
  ['Можно ли перенести сборки из другого лаунчера?', 'Да. Eternal найдёт Prism, MultiMC, ATLauncher, Modrinth App и CurseForge. Сборки можно скопировать к себе или запускать прямо из старой папки, ничего не копируя. Работает и с другого диска.'],
  ['Куда писать в техподдержку?', 'В Telegram-бота: ']
]
useSettings.setState({accentColor:'#cf718d',panelOpacity:0.76})
const download='https://github.com/inczov/aeterna-launcher/releases/download/v'+version+'/Aeterna-Setup-'+version+'.exe'
function Landing(){
  useTheme()
  useEffect(()=>{
    if (!embedded) return
    const wrap = document.querySelector('.wrap')!
    const resize = new ResizeObserver(()=>{
      parent.postMessage({height:Math.ceil(wrap.getBoundingClientRect().height)},location.origin)
    })
    resize.observe(wrap)
    return ()=>resize.disconnect()
  },[])
  const layout=useSettings(s=>s.homeLayout)
  const [icon,setIcon]=useState({bg:'bg-indigo',symbol:'worm-magic',url:null as string|null})
  return <main className={embedded?"landing embedded":"landing"}><div className="wrap">
    {!embedded && <header><img src={logo} alt="" width="34"/> Aeterna <a href="#faq">Вопросы</a><a href={download}>Скачать ↓</a></header>}
    <div className="statistics" id="statistics">
      <small>Демо · пример игровых сессий</small>
      <Stats data={demo}/>
    </div>
    <section>
      <div><small>Переезд</small><h1>Твои сборки<br/>уже здесь</h1>
        <p>Лаунчер сам найдёт сборки. Выбери, где хранить миры и моды.</p>
        <a className="download" target="_top" href={download}>Скачать для Windows x64 ↓</a>
      </div>
      <article><h3>Импорт сборок</h3><p>Демо в браузере. Поиск на диске и перенос доступны в приложении.</p><Migration/></article>
    </section>
    <section>
      <div><small>Иконки</small><h2>Каждому миру<br/>свой значок</h2><p>Совмести фон и значок или выбери картинку с компьютера.</p></div>
      <article><IconPicker {...icon} change={(bg,symbol,url)=>setIcon({bg,symbol,url})}/></article>
    </section>
    <section>
      <div><small>Внешний вид</small><h2>Настраивается<br/>всё. Правда всё</h2><p>Покрути цвет. Страница изменится сразу.</p>
        <article className="preview"><h3>{layout==='library'?'Библиотека':'Игровой экран'}</h3>
        <div className={layout==='library'?'flex items-center gap-4':'grid justify-items-center gap-4'}>
          <img width="64" className="rounded-xl" alt="" style={{background:'url(./icons/'+icon.bg+'.png) center/cover'}} src={icon.url||'./icons/'+icon.symbol+'.png'}/><b>Sky Islands</b><span>▶ Играть</span>
        </div></article>
      </div>
      <article className="themes"><ThemeSettings/></article>
    </section>
    {!embedded && <section id="faq"><div><small>Вопросы</small><h2>Коротко о<br/>главном</h2><p>FAQ Eternal Launcher. Aeterna для Windows скачивается без входа.</p></div>
      <div>{faq.map(([q,a],i)=><details key={q}><summary>{q}</summary><p>{a}{i===7&&<a href="https://t.me/eternal_minecraft_bot">@eternal_minecraft_bot</a>}</p></details>)}</div>
    </section>}
  </div></main>
}
createRoot(document.getElementById('root')!).render(<Landing/>)
