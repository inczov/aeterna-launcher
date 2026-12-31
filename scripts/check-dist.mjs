

import { existsSync, readdirSync, statSync, readFileSync, openSync, readSync, closeSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const ROOT = process.cwd()
const DIST = join(ROOT, 'dist')

const problems = []
const notes = []

const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} МБ`


function sameBytes(a, b) {
  const size = 4 * 1024 * 1024
  const fa = openSync(a, 'r')
  const fb = openSync(b, 'r')
  try {
    const ba = Buffer.alloc(size)
    const bb = Buffer.alloc(size)
    for (;;) {
      const na = readSync(fa, ba, 0, size, null)
      const nb = readSync(fb, bb, 0, size, null)
      if (na !== nb) return false
      if (na === 0) return true
      if (!ba.subarray(0, na).equals(bb.subarray(0, nb))) return false
    }
  } finally {
    closeSync(fa)
    closeSync(fb)
  }
}

function check(label, ok, detail = '') {
  console.log(`  ${ok ? 'OK   ' : 'ОШИБКА'} ${label}${detail ? ` - ${detail}` : ''}`)
  if (!ok) problems.push(label)
}

function listAsar(asarPath) {
  const buf = readFileSync(asarPath)
  const jsonLength = buf.readUInt32LE(12)
  const header = JSON.parse(
    buf.subarray(16, 16 + jsonLength).toString('utf8').replace(/\0+$/, '')
  )

  const files = []
  const walk = (node, prefix) => {
    for (const [name, child] of Object.entries(node.files ?? {})) {
      const full = prefix ? `${prefix}/${name}` : name
      if (child.files) walk(child, full)
      else files.push({ path: full, size: child.size ?? 0 })
    }
  }
  walk(header, '')
  return { files, headerSize: jsonLength }
}


function briefError(err) {
  const text = String(err?.message ?? err)
  return text.length > 160 ? `${text.slice(0, 160)}…` : text
}

console.log('\n=== Сборка Aeterna ===\n')


const unpacked = join(DIST, 'win-unpacked')
console.log('Распакованная программа:')
check('win-unpacked есть', existsSync(unpacked), existsSync(unpacked) ? '' : 'запусти npm run dist')

if (existsSync(unpacked)) {


  const exe = join(unpacked, 'Aeterna.exe')
  const stockExe = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
  check('Aeterna.exe', existsSync(exe), existsSync(exe) ? mb(statSync(exe).size) : 'нет главного файла')

  if (existsSync(exe) && existsSync(stockExe)) {
    const built = statSync(exe)
    const stock = statSync(stockExe)
    const changed = built.size !== stock.size || !sameBytes(exe, stockExe)
    check('иконка и метаданные впечатаны в .exe', changed,
      changed ? `${mb(built.size)} против ${mb(stock.size)} у стокового` : 'файл идентичен стоковому Electron')
  }


  const asar = join(unpacked, 'resources', 'app.asar')
  check('resources/app.asar', existsSync(asar))

  if (existsSync(asar)) {
    let files = []
    try {
      files = listAsar(asar).files
    } catch (err) {
      console.log(`  ОШИБКА не читается app.asar - ${briefError(err)}`)
      problems.push('app.asar повреждён или не поддерживается')
      files = []
    }
    const has = (p) => files.some((f) => f.path === p)
    const paths = new Set(files.map((f) => f.path))

    console.log(`\nВнутри app.asar (${files.length} файлов, ${mb(statSync(asar).size)}):`)

    check('main/index.js', has('out/main/index.js'))
    check('preload/index.js', has('out/preload/index.js'))
    check('renderer/index.html', has('out/renderer/index.html'))


    const js = [...paths].filter((p) => /^out\/renderer\/assets\/.*\.js$/.test(p))
    check('renderer JS-сборка', js.length > 0, js.length ? js.map((p) => p.split('/').pop()).join(', ') : 'нет - будет пустое окно')

    const css = [...paths].filter((p) => /^out\/renderer\/assets\/.*\.css$/.test(p))
    check('renderer CSS', css.length > 0)


    for (const dep of ['adm-zip']) {
      const found = [...paths].some((p) => p.startsWith(`node_modules/${dep}/`))
      check(`зависимость ${dep}`, found, found ? '' : 'забыта, упадёт при запуске игры')
    }


    const rpc = [...paths].filter((p) => p.startsWith('node_modules/@xhayper/discord-rpc/'))
    check('библиотека Discord RPC', rpc.length > 0, rpc.length ? '' : 'нет - статус в Discord не заработает')

    const rest = [...paths].filter((p) => p.startsWith('node_modules/@discordjs/'))
    check('зависимости Discord', rest.length > 0, rest.length ? '' : 'нет - не подключится к Discord')


    const maps = [...paths].filter((p) => p.endsWith('.map'))
    check('исходные карты вырезаны', maps.length === 0, maps.length ? `осталось ${maps.length} - раздувают сборку` : '')
  }


  const locales = join(unpacked, 'locales')
  if (existsSync(locales)) {
    const langs = readdirSync(locales).filter((f) => f.endsWith('.pak'))
    check('языков Chromium немного', langs.length <= 3, `${langs.length}: ${langs.join(', ')}`)
  } else {
    notes.push('папка locales не найдена - сборка не урезалась по языкам')
  }
}


console.log('\nУстановщик:')
const setups = existsSync(DIST)
  ? readdirSync(DIST).filter((f) => f.endsWith('-Setup-' + require('../package.json').version + '.exe') || (f.endsWith('.exe') && f.startsWith('Aeterna')))
  : []

if (!setups.length) {
  problems.push('установщик .exe не собран')
  console.log('  ОШИБКА .exe-установщик не найден')
} else {
  for (const f of setups) {
    const size = statSync(join(DIST, f)).size
    console.log(`  OK    ${f} - ${mb(size)}`)
    check('разумный размер', size > 50 * 1024 * 1024 && size < 250 * 1024 * 1024, mb(size))
  }
}

if (notes.length) {
  console.log('\nЗамечания:')
  for (const n of notes) console.log(`  - ${n}`)
}

console.log(
  problems.length
    ? `\nПроблем: ${problems.length}\n`
    : '\nВсё в порядке - установщик можно запускать\n'
)

process.exit(problems.length ? 1 : 0)