

const UA = 'AeternaLauncher/0.1 (+https://example.invalid)'

const targets = [
  {
    name: 'Mojang: манифест версий',
    url: 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
  },
  {
    name: 'Mojang: манифест с версией latest.release',
    url: 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json',
    pick: (j) => j.versions.find((v) => v.id === j.latest.release)
  },
  {
    name: 'Fabric: список версий',
    url: 'https://meta.fabricmc.net/v2/versions'
  },
  {
    name: 'Fabric: версии для 1.21.1',
    url: 'https://meta.fabricmc.net/v2/versions/1.21.1'
  },
  {
    name: 'Fabric: установщик',
    url: 'https://meta.fabricmc.net/v2/versions/installer'
  },
  {
    name: 'Quilt: версии',
    url: 'https://meta.quiltmc.org/v3/versions'
  },
  {
    name: 'NeoForge: maven',
    url: 'https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml'
  },
  {
    name: 'NeoForge: api версий',
    url: 'https://maven.neoforged.net/api/maven/versions/releases'
  },
  {
    name: 'Modrinth: проект',
    url: 'https://api.modrinth.com/v2/project/fabric-api'
  },
  {
    name: 'Modrinth: версии проекта',
    url: 'https://api.modrinth.com/v2/project/fabric-api/version'
  },
  {
    name: 'PaperMC v3: список проектов',
    url: 'https://fill.papermc.io/v3/projects'
  },
  {
    name: 'PaperMC v3: paper',
    url: 'https://fill.papermc.io/v3/projects/paper'
  },
  {
    name: 'CurseForge: forge (нужен ключ)',
    url: 'https://api.curseforge.com/v1/mods/302585'
  },
  {
    name: 'minecraft.wiki: API версий',
    url: 'https://minecraft.wiki/api.php?action=query&list=allpages&aplimit=5&format=json'
  }
]

const show = (v, depth = 0) => {
  if (v === null || v === undefined) return String(v)
  if (Array.isArray(v)) {
    return `массив[${v.length}]` + (v.length ? ` → ${JSON.stringify(v[0]).slice(0, 220)}` : '')
  }
  if (typeof v === 'object') {
    const keys = Object.keys(v)
    const interesting = keys.filter((k) => /download|count/i.test(k))
    return `объект{${keys.slice(0, 10).join(', ')}}${interesting.length ? ` | счётчики: ${interesting.map((k) => `${k}=${v[k]}`).join(', ')}` : ''}`
  }
  return String(v)
}

for (const t of targets) {
  const started = Date.now()
  try {
    const res = await fetch(t.url, {
      headers: { 'user-agent': UA, accept: 'application/json' },
      signal: AbortSignal.timeout(20000)
    })
    const text = await res.text()
    const ms = Date.now() - started
    console.log(`\n=== ${t.name} [${res.status}] ${ms} мс ===`)
    console.log(`  ${t.url}`)

    let json = null
    try {
      json = JSON.parse(text)
    } catch {
      console.log(`  не JSON, ${text.length} байт: ${text.slice(0, 120).replace(/\n/g, ' ')}`)
      continue
    }

    const picked = t.pick ? t.pick(json) : json
    console.log(`  ${show(picked)}`)


    const found = []
    const walk = (node, path, d) => {
      if (d > 4 || !node || typeof node !== 'object') return
      if (Array.isArray(node)) {
        node.slice(0, 3).forEach((x, i) => walk(x, `${path}[${i}]`, d + 1))
        return
      }
      for (const [k, val] of Object.entries(node)) {
        if (/download/i.test(k) && typeof val === 'number') found.push(`${path}.${k} = ${val}`)
        if (d < 3) walk(val, `${path}.${k}`, d + 1)
      }
    }
    walk(json, '', 0)
    if (found.length) console.log(`  НАЙДЕНО: ${[...new Set(found)].slice(0, 8).join(' | ')}`)
  } catch (err) {
    console.log(`\n=== ${t.name} === ошибка: ${err.message}`)
  }
}
