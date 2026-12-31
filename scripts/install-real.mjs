

import { build } from 'esbuild'
import { mkdtempSync, rmSync, statSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const version = process.argv[2] ?? '1.21.1'
const workdir = mkdtempSync(join(tmpdir(), 'aeterna-install-'))
const outFile = join(workdir, 'bundle.cjs')

await build({
  stdin: {
    contents: `
      export { installVersion } from './electron/main/game/install.ts'
      export { defaultGameDir, layoutFor, clientJarName } from './electron/main/game/paths.ts'
      export { installedVersions } from './electron/main/game/install.ts'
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

const gameDir = api.defaultGameDir()
const fmt = (bytes) => `${(bytes / 1048576).toFixed(0)} МБ`

console.log(`=== Установка Minecraft ${version} ===`)
console.log(`Папка игры: ${gameDir}\n`)

let lastPct = -1
const started = Date.now()

const { layout, versionJson } = await api.installVersion(gameDir, version, (p) => {
  const pct = Math.round(p.progress * 100)

  if (pct !== lastPct) {
    lastPct = pct
    const over = p.downloadedBytes > p.totalBytes ? '  <-- ПЕРЕБОР!' : ''
    process.stdout.write(
      `\r${String(pct).padStart(3)}% | ${p.filesDone}/${p.filesTotal} файлов | ` +
        `${fmt(p.downloadedBytes)} / ${fmt(p.totalBytes)} | ` +
        `${(p.speedBytesPerSecond / 1048576).toFixed(1)} МБ/с | ${p.file.slice(0, 38).padEnd(38)}${over}   `
    )
  }

  if (p.phase === 'error') {
    console.log(`\n\nОШИБКА: ${p.error ?? p.file}`)
  }
})

process.stdout.write('\n\n')

const seconds = ((Date.now() - started) / 1000).toFixed(0)
console.log(`Установлено за ${seconds} с`)
console.log(`  клиент: ${statSync(join(layout.versionDir, api.clientJarName(versionJson))).size} байт`)
console.log(`  установленные версии: ${(await api.installedVersions(gameDir)).join(', ') || '-'}`)

rmSync(workdir, { recursive: true, force: true })
process.exit(0)