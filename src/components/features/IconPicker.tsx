const backgrounds = 'amber blue green indigo orange pink purple red teal graphite'.split(' ').map(x => 'bg-'+x)
const symbols = 'tech magic survival space adventure farm horror sea pirate miner rpg skyblock'.split(' ').map(x=>'worm-'+x)
const folders = 'garden magic miner space tech'.split(' ')
const asset = (name:string) => './icons/'+name+'.png'

type Choice = string | null
export function IconPicker({bg,symbol,url,change}:{
  bg:Choice; symbol:Choice; url:Choice
  change:(bg:string,symbol:string,url:Choice)=>void
}) {
  const base = bg || 'bg-indigo'
  const mark = symbol || 'worm-magic'
  function row(label:string, names:string[], background=false) {
    return <div className="my-3"><strong className="text-xs">{label}</strong>
      <div className="mt-2 flex flex-wrap gap-2">{names.map(name=>
        <button type="button" className="size-10 rounded-lg border border-[var(--stroke)] p-1" key={name}
          aria-pressed={!url && (background?base:mark)===name}
          style={{outline:!url && (background?base:mark)===name?'2px solid var(--accent)':undefined}}
          onClick={()=>change(background?name:base,background?mark:name,null)}>
          <img src={asset(name)} alt={name} />
        </button>)}</div></div>
  }
  return <div className="flex flex-wrap items-center gap-6">
    <img alt="Предпросмотр" className="size-28 rounded-2xl object-contain" src={url || asset(mark)}
      style={{background:url?undefined:'url('+asset(base)+') center/cover'}}/>
    <div className="min-w-0 flex-1 basis-64">
      {row('Фон',[...backgrounds,...folders.map(x=>'folder_'+x+'_background')],true)}
      {row('Сборки',symbols)}
      {row('Папки',folders.map(x=>'folder_'+x+'_icon'))}
      <label className="cursor-pointer text-sm underline">Загрузить свою картинку
        <input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>{
          const file=e.target.files?.[0]
          if(!file) return
          e.target.value=''
          const reader=new FileReader()
          reader.onload=()=>change(base,mark,String(reader.result))
          reader.readAsDataURL(file)
        }}/>
      </label>
    </div>
  </div>
}
