import { useEffect, useState } from 'react'
import { gameApi } from '@/lib/api'
import { useSettings } from '@/store/settings'

const names = { prism:'Prism / MultiMC', atlauncher:'ATLauncher', modrinth:'Modrinth App', curseforge:'CurseForge', custom:'Своя папка' }
type Source = keyof typeof names
type Pack = {name:string; path:string; version:string}
const samples = ['Sky Islands','Industrial Age','Wild Woods','Magic World','My World'].map((name,i)=>({
  name, version:['1.21.1','1.20.1','1.21.4','1.19.2','1.21'][i],path:'D:\\Games\\'+name
}))
export function Migration({onImported}:{onImported?:()=>Promise<void>}) {
  const desktop=!!window.aeterna
  const gameDir=useSettings(s=>s.gameDir)
  const [source,setSource]=useState<Source>('prism')
  const [groups,setGroups]=useState<Partial<Record<Source,Pack[]>>>(()=>desktop?{}:Object.fromEntries(Object.keys(names).map((k,i)=>[k,[samples[i]]])))
  const [mode,setMode]=useState<'copy'|'direct'>('copy')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  async function scan(folder?:string) {
    setBusy(true)
    try {
      const result=await gameApi.discoverExternalLaunchers(folder)
      if(!result.ok) throw Error(result.message)
      const next:Partial<Record<Source,Pack[]>>={}
      for(const item of result.launchers || []) {
        const key=item.id==='multimc'?'prism':item.id as Source
        next[key]=[...(next[key]||[]),...item.builds as Pack[]]
      }
      setGroups(next)
      setSource(folder?'custom':Object.keys(next).find(k=>next[k as Source]?.length) as Source || 'prism')
    } catch(e){setMessage(String(e))} finally {setBusy(false)}
  }
  useEffect(()=>{if(desktop) void scan()},[])
  async function run(pack:Pack){
    setBusy(true)
    try {
      if(desktop){
        const result=await gameApi.importExternalBuild(gameDir,pack,mode)
        if(!result.ok) throw Error(result.message)
        await onImported?.()
      }
      setMessage((desktop?'':'Пример · ')+pack.name+(mode==='copy'?' → Библиотека':' → '+pack.path))
    } catch(e){setMessage(String(e))} finally {setBusy(false)}
  }
  const button='rounded-xl border border-[var(--stroke)] px-3 py-2 text-sm aria-pressed:border-[var(--accent)] aria-pressed:bg-[rgba(var(--accent-rgb),0.14)]'
  return <div>
    <div className="flex flex-wrap gap-2">{(Object.keys(names) as Source[]).map(key=>
      <button key={key} disabled={busy} className={button} aria-pressed={key===source} onClick={()=>{setSource(key);setMessage('')}}>
        {key!=='custom'&&<img src={'./icons/'+key+'.png'} alt="" className="mr-2 inline size-5"/>}{names[key]}
      </button>)}</div>
    {source==='custom' && <button className="mt-4 underline" onClick={async()=>{
      if(desktop){
        const dir=await window.aeterna?.dialog.pickDirectory()
        if(dir) await scan(dir)
      } else {
        const input=document.createElement('input')
        input.type='file'
        input.webkitdirectory=true
        input.onchange=()=>{
          const files=Array.from(input.files||[])
          const name=files[0]?.webkitRelativePath.split('/')[0]
          if(!name)return
          const markers:Record<string,string>={'instance.cfg':'Prism / MultiMC','minecraftinstance.json':'CurseForge','profile.json':'Modrinth App','instance.json':'ATLauncher'}
          const version=files.map(f=>markers[f.name]).find(Boolean)||'Своя папка'
          setGroups({...groups,custom:[{name,version,path:name}]})
          setMessage('')
        }
        input.click()
      }
    }}>Выбрать папку на диске</button>}
    <div className="my-5 flex flex-wrap gap-2">
      {(['copy','direct'] as const).map(m=><button key={m} className={button} aria-pressed={mode===m} disabled={busy}
        onClick={()=>{setMode(m);setMessage('')}}>{m==='copy'?'Копировать в библиотеку':'Запускать на месте'}</button>)}
    </div>
    <p className="text-sm">{mode==='copy'?'Моды, настройки и миры скопируются в Aeterna.':'Игра будет сохранять изменения в исходной папке.'}</p>
    <div className="max-h-60 overflow-auto">{groups[source]?.map(pack=>
      <div key={pack.path} className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--stroke)] pt-4">
        <div className="min-w-0 break-all"><b>{pack.name} · {pack.version}</b><div className="text-xs opacity-70">{pack.path}</div></div>
        <button disabled={busy} className="rounded-full bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-bold text-[var(--btn-primary-fg)]" onClick={()=>void run(pack)}>
          {desktop?'Импортировать':'Показать результат'}</button>
      </div>)}</div>
    <div role="status" className="mt-3 break-all text-sm">{busy?'Подождите…':message||(!groups[source]?.length?'Сборки не найдены':'')}</div>
  </div>
}
