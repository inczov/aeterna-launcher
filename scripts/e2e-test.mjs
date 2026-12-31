

import { build } from 'esbuild'
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const version = process.argv[2] ?? '1.8.9'
const gameDir =
  process.env.AETERNA_TEST_DIR ?? join(mkdtempSync(join(tmpdir(), 'aeterna-e2e-')), 'mc')
const workdir = mkdtempSync(join(tmpdir(), 'aeterna-selftest-'))
const outFile = join(workdir, 'bundle.cjs')

await build({
  stdin: {
    contents: `
      export { installVersion } from './electron/main/game/install.ts'
      export { defaultGameDir, layoutFor } from './electron/main/game/paths.ts'
      export { layoutFor, clientJarName } from './electron/main/game/paths.ts'
      export { launchGame, stopGame } from './electron/main/game/launch.ts'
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

const fmt = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
const dump = (p) => (existsSync(p) ? `${statSync(p).size} B` : 'НЕТ ФАЙЛА')

console.log(`=== E2E: установка и запуск Minecraft ${version} ===\n`)
console.log(`Папка: ${gameDir}\n`)


const t0 = Date.now()
const { versionJson, layout } = await api.installVersion(gameDir, version, (p) => {
  const line = `[${String(Math.round(p.progress * 100)).padStart(3)}%] ${p.file} (${fmt(p.downloadedBytes)})`
  process.stdout.write(`\r${line}`.padEnd(110))
})
process.stdout.write('\n\n')

console.log(`Установлено за ${((Date.now() - t0) / 1000).toFixed(1)} с`)
console.log(`  клиент: ${dump(join(layout.versionDir, api.clientJarName(versionJson)))}`)
console.log(`  versions: ${existsSync(layout.versionsDir) ? 'есть' : 'НЕТ'}`)
console.log(`  libraries: ${existsSync(layout.librariesDir) ? 'есть' : 'НЕТ'}`)
console.log(`  assets: ${existsSync(layout.assetsDir) ? 'есть' : 'НЕТ'}`)
console.log(`  natives: ${existsSync(layout.nativesDir) ? readdirSync(layout.nativesDir).length : 0} файл(ов)\n`)


const account = {
  id: 'e2e',
  username: 'AeternaTest',
  uuid: '00000000000000000000000000000000',
  mcToken: 'e2e-fake-token',
  mcTokenExpires: Date.now() + 3600000,
  refreshToken: '',
  addedAt: Date.now(),
  lastUsedAt: Date.now(),
  favourite: false
}

console.log('Запуск JVM...\n')
const lines = []

const result = await api.launchGame(
  versionJson,
  {
    gameDir,
    versionId: version,
    account,
    ram: 1024,
    fullscreen: false,
    width: 854,
    height: 480
  },
  (line) => {
    lines.push(line)
    console.log(`  [${line.level}] ${line.text.slice(0, 140)}`)
  },
  (code) => console.log(`\nИгра завершилась с кодом ${code}`)
)

console.log('\n---')
console.log(`PID: ${result.pid}`)
console.log(`Java: ${result.javaVersion}`)
console.log(`Main class: ${result.mainClass}`)
console.log(`Записей в classpath: ${result.classpathSize}`)
console.log(`Предупреждение: ${result.warning ?? 'нет'}`)

const deadline = Date.now() + 60000
while (Date.now() < deadline && lines.length < 12) {
  await new Promise((r) => setTimeout(r, 500))
}

api.stopGame()
await new Promise((r) => setTimeout(r, 800))

console.log(`\nСтрок вывода игры: ${lines.length}`)
console.log(lines.length > 0 ? 'OK: JVM запустился и игра пишет логи' : 'FAIL: игра не дала ни одной строки')

rmSync(workdir, { recursive: true, force: true })
process.exit(lines.length > 0 ? 0 : 1)