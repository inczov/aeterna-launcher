

import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'

const version = process.argv[2] ?? '1.21.1'
const count = Number(process.argv[3] ?? 60)
const threads = Number(process.argv[4] ?? 6)

const workdir = mkdtempSync(join(tmpdir(), 'aeterna-conc-'))
const outFile = join(workdir, 'bundle.cjs')

await build({
  stdin: {
    contents: `
      export { downloadFile, sha1File, pool } from './electron/main/util/http.ts'
      export { getVersionJson } from './electron/main/game/manifest.ts'
      export { planInstall, layoutFor } from './electron/main/game/paths.ts'
    `,
    resolveDir: process.cwd(),
    loader: 'ts'
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: outFile,
  external: ['electron'],
  logLevel: 'error'
})

const api = createRequire(import.meta.url)(outFile)

const gameDir = join(workdir, 'mc')
const { json } = await api.getVersionJson(gameDir, version)
const layout = api.layoutFor(gameDir, json.id)
const plan = await api.planInstall(layout, json)

const files = plan.files.filter((f) => f.category === 'asset' && f.sha1).slice(0, count)
const work = join(workdir, 'out')

let done = 0
let bad = 0
let bytes = 0
let lastReport = Date.now()

console.log(`Версия ${version}: ${files.length} файлов, потоков ${threads}\n`)

await api.pool(files, threads, async (file) => {
  const dest = join(work, file.dest.replace(/[:\\]/g, '_'))
  await mkdir(dirname(dest), { recursive: true })
  try {
    await api.downloadFile({
      url: file.url,
      dest,
      sha1: file.sha1,
      expectedSize: file.size,
      onBytes: (n) => {
        bytes += n
      }
    })
    const actual = await api.sha1File(dest)
    if (actual !== file.sha1) {
      bad++
      console.log(`  ХЕШ  ${file.label}`)
    }
  } catch (err) {
    bad++
    const text = String(err?.message ?? err)
    console.log(`  ОШИБКА ${file.label}`)
    console.log(`         ${text.split('\n').slice(0, 3).join('\n         ')}`)
  }
  done++
  if (Date.now() - lastReport > 1000) {
    lastReport = Date.now()
    process.stdout.write(`\r  ${done}/${files.length} файлов, ошибок ${bad}, ${(bytes / 1048576).toFixed(0)} МБ`)
  }
})

console.log(`\n\nИтог: успешно ${done - bad} из ${done}, ошибок ${bad}`)
console.log(`Суммарно принято байт: ${(bytes / 1048576).toFixed(0)} МБ`)

rmSync(workdir, { recursive: true, force: true })
process.exit(bad === 0 ? 0 : 1)