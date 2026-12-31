

import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const version = process.argv[2] ?? '1.21.1'
const workdir = mkdtempSync(join(tmpdir(), 'aeterna-selftest-'))
const outFile = join(workdir, 'bundle.cjs')

await build({
  stdin: {
    contents: `
      export { getManifest, getVersionJson } from './electron/main/game/manifest.ts'
      export { layoutFor, planInstall, isVersionInstalled, planLibraries } from './electron/main/game/paths.ts'
      export { detectJava, pickJava } from './electron/main/game/java.ts'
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

const game = createRequire(import.meta.url)(outFile)

const gameDir = join(workdir, 'mc')
const fmt = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

console.log('=== Aeterna self-test ===\n')


const manifest = await game.getManifest(gameDir)
console.log(`Манифест: ${manifest.versions.length} версий`)
console.log(`Последний релиз: ${manifest.latest.release}`)
console.log(`Последний снапшот: ${manifest.latest.snapshot}\n`)


const { json } = await game.getVersionJson(gameDir, version)
console.log(`Версия ${json.id} (${json.type})`)
console.log(`  mainClass: ${json.mainClass}`)
console.log(`  assetIndex: ${json.assetIndex.id}`)
console.log(`  нужна Java: ${json.javaVersion?.majorVersion ?? '-'}`)
console.log(`  библиотек: ${json.libraries.length}`)
console.log(`  формат аргументов: ${json.arguments ? 'modern (1.13+)' : 'legacy (minecraftArguments)'}\n`)


const layout = game.layoutFor(gameDir, json.id)
const plan = await game.planInstall(layout, json)
const byCat = {}
for (const f of plan.files) byCat[f.category] = (byCat[f.category] ?? 0) + 1
console.log(`Файлов к скачиванию: ${plan.files.length}`)
for (const [cat, count] of Object.entries(byCat)) {
  const bytes = plan.files.filter((f) => f.category === cat).reduce((s, f) => s + (f.size ?? 0), 0)
  console.log(`  ${cat}: ${count} шт. (${fmt(bytes)})`)
}
console.log(`  ИТОГО: ${fmt(plan.totalBytes)}`)
console.log(`  native-jar: ${plan.nativeJars.length}`)
console.log(`  уже установлена: ${await game.isVersionInstalled(layout, json)}\n`)


const libs = game.planLibraries(json)
console.log(`Библиотек для Windows: ${libs.length}`)
console.log(`  с нативами: ${libs.filter((l) => l.natives).length}\n`)


const javas = await game.detectJava()
console.log(`Java найдено: ${javas.length}`)
for (const j of javas) console.log(`  Java ${j.major} (${j.version}) - ${j.path} [${j.source}]`)
const required = json.javaVersion?.majorVersion ?? null
const picked = game.pickJava(javas, required)
console.log(`  для ${json.id} выбрана: ${picked ? `Java ${picked.major}` : 'НЕТ'}\n`)

const ok = manifest.versions.length > 0 && plan.files.length > 0
console.log(ok ? 'OK: манифест и план файлов получены' : 'FAIL: пустые ответы')

rmSync(workdir, { recursive: true, force: true })
process.exit(ok ? 0 : 1)