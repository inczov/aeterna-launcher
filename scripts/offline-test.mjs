

import { build } from 'esbuild'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const version = process.argv[2] ?? '1.8.9'
const gameDir =
  process.env.AETERNA_TEST_DIR ?? join(mkdtempSync(join(tmpdir(), 'aeterna-off-')), 'mc')
const workdir = mkdtempSync(join(tmpdir(), 'aeterna-selftest-'))
const outFile = join(workdir, 'bundle.cjs')

await build({
  stdin: {
    contents: `
      export { installVersion } from './electron/main/game/install.ts'
      export { launchGame, stopGame } from './electron/main/game/launch.ts'
      export { offlineUuid } from './electron/main/util/offline.ts'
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

const nick = 'AeternaTest'
const uuid = api.offlineUuid(nick)
console.log(`=== Локальный аккаунт: ${nick} ===`)
console.log(`Offline UUID: ${uuid}`)

const account = {
  id: `offline-${nick.toLowerCase()}`,
  username: nick,
  uuid,
  offline: true,
  mcToken: '0',
  mcTokenExpires: Number.MAX_SAFE_INTEGER,
  refreshToken: '',
  addedAt: Date.now(),
  lastUsedAt: Date.now(),
  favourite: false
}

let versionJson
if (existsSync(join(gameDir, 'versions'))) {
  console.log('Версия уже скачана, используем её')
  const { readFileSync } = await import('node:fs')
  versionJson = JSON.parse(
    readFileSync(join(gameDir, 'versions', version, `${version}.json`), 'utf8')
  )
} else {
  console.log('Скачиваем версию…\n')
  const installed = await api.installVersion(gameDir, version, (p) => {
    process.stdout.write(`\r[${String(Math.round(p.progress * 100)).padStart(3)}%] ${p.file}`.padEnd(90))
  })
  process.stdout.write('\n')
  versionJson = installed.versionJson
}

console.log('\nЗапуск с локальным аккаунтом…\n')
const lines = []

await api.launchGame(
  versionJson,
  { gameDir, versionId: version, account, ram: 1024, width: 854, height: 480 },
  (line) => {
    lines.push(line)
    console.log(`  [${line.level}] ${line.text.slice(0, 130)}`)
  },
  (code) => console.log(`\nИгра завершилась с кодом ${code}`)
)

const deadline = Date.now() + 60000
while (Date.now() < deadline && lines.length < 10) {
  await new Promise((r) => setTimeout(r, 500))
}

api.stopGame()
await new Promise((r) => setTimeout(r, 800))

const gotUser = lines.some((l) => l.text.includes(`Setting user: ${nick}`))
console.log(`\nСтрок вывода: ${lines.length}`)
console.log(gotUser ? `OK: игра приняла ник «${nick}»` : 'FAIL: ник не передан игре')

rmSync(workdir, { recursive: true, force: true })
process.exit(gotUser ? 0 : 1)