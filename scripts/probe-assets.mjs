

import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const version = process.argv[2] ?? '1.21.1'
const count = Number(process.argv[3] ?? 12)
const workdir = mkdtempSync(join(tmpdir(), 'aeterna-probe-'))
const outFile = join(workdir, 'bundle.cjs')

await build({
  stdin: {
    contents: `
      export { downloadFile, sha1File } from './electron/main/util/http.ts'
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

const assets = plan.files.filter((f) => f.category === 'asset').slice(0, count)
console.log(`Версия ${version}: проверяем ${assets.length} ресурсов\n`)

let ok = 0
let bad = 0

for (const file of assets) {
  const started = Date.now()
  try {
    await api.downloadFile({
      url: file.url,
      dest: join(workdir, file.dest.replace(/[:\\]/g, '_')),
      sha1: file.sha1,
      expectedSize: file.size,
      onBytes: () => {}
    })
    const actual = await api.sha1File(join(workdir, file.dest.replace(/[:\\]/g, '_')))
    const good = actual === file.sha1
    if (good) ok++
    else bad++
    console.log(`  ${good ? 'OK  ' : 'ХЕШ'} ${file.label} (${Date.now() - started} мс)`)
  } catch (err) {
    bad++
    const text = String(err?.message ?? err)
    console.log(`  ОШИБКА ${file.label}`)
    console.log(`         ${text.split('\n').slice(0, 4).join('\n         ')}`)
  }
}

console.log(`\nИтог: успешно ${ok}, проблемных ${bad}`)

rmSync(workdir, { recursive: true, force: true })
process.exit(bad === 0 ? 0 : 1)