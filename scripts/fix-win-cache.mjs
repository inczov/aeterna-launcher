

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const CACHE =
  process.env.ELECTRON_BUILDER_CACHE ??
  join(process.env.LOCALAPPDATA ?? process.env.APPDATA, 'electron-builder', 'Cache')

const BASE = 'https://github.com/electron-userland/electron-builder-binaries/releases/download'

const SEVEN_ZIP = join(process.cwd(), 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe')

const ARCHIVES = [
  {
    tool: 'winCodeSign',
    version: '2.6.0',
    skip: ['darwin\\*', 'linux\\*'],
    expect: ['rcedit-x64.exe']
  },
  { tool: 'nsis', version: '3.0.4.1', skip: [], expect: ['makensis.exe'] },
  {
    tool: 'nsis-resources',
    version: '3.4.1',
    skip: [],
    expect: ['plugins/x64-unicode/nsis7z.dll']
  }
]

if (!existsSync(SEVEN_ZIP)) {
  console.error('Не найден 7za.exe - сначала выполни npm install')
  process.exit(1)
}

let failed = 0

console.log(`Кэш сборщика: ${CACHE}\n`)



mkdirSync(CACHE, { recursive: true })

for (const { tool, version, skip, expect } of ARCHIVES) {
  const full = `${tool}-${version}`
  const target = join(CACHE, tool, full)
  const stamp = join(target, '.ready')

  const ready = existsSync(stamp) && expect.every((f) => existsSync(join(target, f)))
  if (ready) {
    console.log(`  пропуск  ${tool} ${version} - уже на месте`)
  } else {
    if (existsSync(target)) rmSync(target, { recursive: true, force: true })

    const url = `${BASE}/${tool}-${version}/${tool}-${version}.7z`
    const archive = join(CACHE, `${tool}-${version}.tmp.7z`)

    process.stdout.write(`  скачиваю ${tool}-${version} ... `)
    const dl = spawnSync(
      process.execPath,
      [
        '-e',
        `fetch(process.argv[1]).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer()})
          .then(b=>require('fs').writeFileSync(process.argv[2],Buffer.from(b)))
          .catch(e=>{console.error(e.message);process.exit(1)})`,
        url,
        archive
      ],
      { stdio: ['ignore', 'inherit', 'inherit'] }
    )
    if (dl.status !== 0) {
      console.log('ошибка загрузки')
      rmSync(archive, { force: true })
      failed++
      continue
    }
    console.log(`${(statSync(archive).size / 1048576).toFixed(1)} МБ`)



    mkdirSync(target, { recursive: true })
    const args = ['x', '-bd', '-y', archive, `-o${target}`]
    for (const pattern of skip) args.push(`-x!${pattern}`)

    const ex = spawnSync(SEVEN_ZIP, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    rmSync(archive, { force: true })

    if (ex.status !== 0) {
      console.log(`  ОШИБКА распаковки ${tool}`)
      console.error(String(ex.stderr).trim())
      rmSync(target, { recursive: true, force: true })
      failed++
      continue
    }

    const missing = expect.filter((f) => !existsSync(join(target, f)))
    if (missing.length) {
      console.log(`  ОШИБКА: в архиве нет ${missing.join(', ')}`)
      rmSync(target, { recursive: true, force: true })
      failed++
      continue
    }

    writeFileSync(stamp, 'ok')
    console.log(`  готово    ${full}`)
  }
}




let junkCount = 0
for (const tool of ['winCodeSign', 'nsis', 'nsis-resources']) {
  const dir = join(CACHE, tool)
  if (!existsSync(dir)) continue
  for (const name of readdirSync(dir)) {
    if (!/^\d+(\.7z)?$/.test(name)) continue
    rmSync(join(dir, name), { recursive: true, force: true })
    junkCount++
  }
}
if (junkCount) console.log(`\nУбрано временных файлов: ${junkCount}`)

if (failed) {
  console.log(`\nНе удалось подготовить: ${failed}. Смотри сообщения выше.`)
  process.exit(1)
}

console.log('\nКэш готов, можно запускать: npm run dist')