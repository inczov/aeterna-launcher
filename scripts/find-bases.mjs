

const H = { 'user-agent': 'Aeterna/0.1' }

const WANT = [
  { key: 'Aether', loader: 'fabric', game: '1.21.11', mods: 148 },
  { key: 'Aurora', loader: 'neoforge', game: '1.21.8', mods: 212 },
  { key: 'Legacy', loader: 'forge', game: '1.8.9', mods: 64 },
  { key: 'Vanilla+', loader: 'fabric', game: '1.21.11', mods: 22 }
]

const search = async (loader, game) => {
  const facets = encodeURIComponent(
    JSON.stringify([['project_type:modpack'], [`categories:${loader}`], [`versions:${game}`]])
  )
  const url = `https://api.modrinth.com/v2/search?facets=${facets}&sort=downloads&limit=20`
  const res = await fetch(url, { headers: H })
  if (!res.ok) return []
  return (await res.json()).hits ?? []
}

for (const w of WANT) {
  console.log(`\n=== ${w.key}: ${w.loader} / ${w.game} (ищем ~${w.mods} модов) ===`)
  const hits = await search(w.loader, w.game)
  if (!hits.length) {
    console.log('  ничего не найдено')
    continue
  }

  const rows = []
  for (const h of hits.slice(0, 8)) {
    let deps = null
    let dl = 0
    try {
      const v = await fetch(`https://api.modrinth.com/v2/version/${h.latest_version}`, { headers: H })
      if (v.ok) {
        const ver = await v.json()
        deps = ver.dependencies?.length ?? 0
        dl = ver.downloads ?? 0
      }
    } catch {

    }
    rows.push({
      id: h.project_id,
      slug: h.slug,
      title: h.title,
      author: h.organization || h.author,
      mods: deps,
      versionDl: dl,
      downloads: h.downloads,
      follows: h.follows,
      versions: (h.versions ?? []).length
    })
  }

  rows.sort((a, b) => {
    if (a.mods === null || b.mods === null) return 0
    return Math.abs(a.mods - w.mods) - Math.abs(b.mods - w.mods)
  })

  for (const r of rows) {
    console.log(
      `  ${r.slug.padEnd(26)} модов:${String(r.mods).padStart(4)}  загрузок:${String(r.downloads).padStart(11)}  версий:${String(r.versions).padStart(3)}  ${r.author}`
    )
  }
}
