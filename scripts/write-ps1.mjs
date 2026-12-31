import { readFileSync, writeFileSync } from 'node:fs'

const [target, body] = process.argv.slice(2)
if (!target || !body) {
  console.error('Укажи путь к .ps1 и путь к .body')
  process.exit(1)
}

writeFileSync(target, '\uFEFF' + readFileSync(body, 'utf8'), 'utf8')
console.log('записано с BOM:', target)
