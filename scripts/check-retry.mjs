

import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const version = process.argv[2] ?? '1.8.9'
const workdir = mkdtempSync(join(tmpdir(), 'aeterna-retry-'))
const outFile = join(workdir, 'bundle.cjs')

await build({
  stdin: {
    contents: `
      export { downloadFile, sha1File, fetchJson } from './electron/main/util/http.ts'
      export { getVersionJson } from './electron/main/game/manifest.ts'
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

const { downloadFile, sha1File, getVersionJson } = createRequire(import.meta.url)(outFile)

const gameDir = join(workdir, 'mc')
const { json } = await getVersionJson(gameDir, version)

const target = json.downloads.client
console.log(`Файл: ${target.path} (${(target.size / 1024 / 1024).toFixed(1)} МБ)`)

const dest = join(workdir, 'client.jar')


const first = await downloadFile({
  url: target.url,
  dest,
  sha1: target.sha1,
  expectedSize: target.size
})
const hash1 = await sha1File(dest)
console.log(`1) скачали за ${(first / 1024 / 1024).toFixed(1)} МБ, хеш ${hash1.slice(0, 12)}…`)
console.log(`   совпадает с ожидаемым: ${hash1 === target.sha1}`)


const t0 = Date.now()
await downloadFile({ url: target.url, dest, sha1: target.sha1, expectedSize: target.size })
console.log(`2) повторный вызов: ${Date.now() - t0} мс (файл пропущен)`)


const garbage = Buffer.from('испорченный файл, хеш не сойдётся'.repeat(2000))
writeFileSync(dest, garbage)
console.log(`3) испортили файл на диске (${garbage.length} байт)`)

const t1 = Date.now()
await downloadFile({ url: target.url, dest, sha1: target.sha1, expectedSize: target.size })
const hash3 = await sha1File(dest)
console.log(`   перекачали за ${((Date.now() - t1) / 1000).toFixed(1)} с, хеш ${hash3.slice(0, 12)}…`)
console.log(`   починился: ${hash3 === target.sha1}`)


const t2 = Date.now()
let err = null
try {
  await downloadFile({
    url: target.url.replace(/https:/, 'https://127.0.0.1:1:'),
    dest: join(workdir, 'bad.jar'),
    sha1: target.sha1
  })
} catch (e) {
  err = e
}
console.log(`4) битый URL: ${((Date.now() - t2) / 1000).toFixed(1)} с -> ${err ? String(err.message).slice(0, 70) : 'ошибки нет'}`)

rmSync(workdir, { recursive: true, force: true })
process.exit(hash1 === target.sha1 && hash3 === target.sha1 ? 0 : 1)