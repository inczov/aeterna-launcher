

import { readdir, readFile } from 'node:fs/promises'
import { join, extname } from 'node:path'

const ROOTS = ['src', 'electron', 'scripts']
const EXT = new Set(['.ts', '.tsx', '.css', '.mjs', '.js', '.md', '.html'])
const SKIP = new Set(['node_modules', 'out', 'dist', '.vite'])

const MARKERS = [
  { name: 'символ замены U+FFFD', re: /\uFFFD/g },
  { name: 'битые вопросительные знаки', re: /\?{2,}\s*[А-Яа-яЁё]/g },
  { name: 'заглавная кириллица + градус', re: /[\u0420\u0421\u0401\u0402]\u00B0/g }
]

let problems = 0

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      await walk(path)
    } else if (EXT.has(extname(entry.name))) {
      const text = await readFile(path, 'utf8')
      const hits = []
      for (const marker of MARKERS) {
        for (const match of text.match(marker.re) ?? []) hits.push(`${marker.name}: ${match}`)
      }
      if (hits.length) {
        problems++
        console.log(path)
        const line = text.split('\n').findIndex((l) => hits.some((h) => l.includes(h.split(': ')[1])))
        console.log(`   строка ${line + 1}: ${(text.split('\n')[line] ?? '').trim().slice(0, 90)}`)
      }
    }
  }
}

for (const root of ROOTS) await walk(root)

console.log(problems ? `\nФайлов с битым текстом: ${problems}` : '\nБитых файлов нет')
process.exit(problems ? 1 : 0)