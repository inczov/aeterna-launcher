

import { app } from 'electron'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { Client } = require('@xhayper/discord-rpc')

app.whenReady().then(async () => {
  setTimeout(() => {
    console.error('Истекло время')
    app.exit(1)
  }, 40000)

  const c = new Client({ clientId: '123456789012345678' })

  c.on('debug', (msg) => console.log('  debug:', msg))
  c.on('ready', () => console.log('  ГОТОВО'))
  c.on('error', (e) => console.log('  ошибка:', e?.message ?? e))
  c.on('disconnected', () => console.log('  отключён'))

  console.log('пробуем подключиться...')
  try {
    await c.login()
    console.log('login() вернулся')
  } catch (e) {
    console.log('login() бросил:', e?.message ?? e)
  }

  await new Promise((r) => setTimeout(r, 3000))
  app.exit(0)
})
