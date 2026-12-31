

const { app, BrowserWindow, nativeImage } = require('electron')
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')

const ROOT = join(__dirname, '..')
const SVG = join(ROOT, 'resources', 'logo.svg')
const OUT_DIR = join(ROOT, 'build')

const SIZES = [256, 128, 64, 48, 32, 24, 16]

const RASTER = 512

function buildIco(entries) {

  const images = entries.map(({ size, bmp }) => {
    const header = Buffer.alloc(40)
    header.writeUInt32LE(40, 0)
    header.writeInt32LE(size, 4)
    header.writeInt32LE(size * 2, 8)
    header.writeUInt16LE(1, 12)
    header.writeUInt16LE(32, 14)

    const stride = size * 4
    const flipped = Buffer.alloc(stride * size)
    for (let y = 0; y < size; y++) {
      const src = (size - 1 - y) * stride
      bmp.copy(flipped, y * stride, src, src + stride)
    }

    const maskStride = Math.ceil(size / 32) * 4
    const mask = Buffer.alloc(maskStride * size)

    const image = Buffer.concat([header, flipped, mask])
    header.writeUInt32LE(image.length, 20)

    return image
  })

  const dir = Buffer.alloc(6 + entries.length * 16)
  dir.writeUInt16LE(0, 0)
  dir.writeUInt16LE(1, 2)
  dir.writeUInt16LE(entries.length, 4)

  let offset = dir.length
  entries.forEach(({ size }, i) => {
    const at = 6 + i * 16
    dir.writeUInt8(size >= 256 ? 0 : size, at)
    dir.writeUInt8(size >= 256 ? 0 : size, at + 1)
    dir.writeUInt8(0, at + 2)
    dir.writeUInt8(0, at + 3)
    dir.writeUInt16LE(1, at + 4)
    dir.writeUInt16LE(32, at + 6)
    dir.writeUInt32LE(images[i].length, at + 8)
    dir.writeUInt32LE(offset, at + 12)
    offset += images[i].length
  })

  return Buffer.concat([dir, ...images])
}

function parseIco(buf) {
  const count = buf.readUInt16LE(4)
  const result = []

  for (let i = 0; i < count; i++) {
    const at = 6 + i * 16
    const width = buf.readUInt8(at) || 256
    const height = buf.readUInt8(at + 1) || 256
    const bytes = buf.readUInt32LE(at + 8)
    const offset = buf.readUInt32LE(at + 12)

    const headerSize = buf.readUInt32LE(offset)
    const biHeight = buf.readInt32LE(offset + 8)

    if (headerSize !== 40 || biHeight !== height * 2) {
      throw new Error(`Запись ${i}: неожиданный заголовок (${headerSize}, ${biHeight})`)
    }


    const stride = width * 4
    const pixels = Buffer.alloc(stride * height)
    const start = offset + headerSize
    for (let y = 0; y < height; y++) {
      const src = start + (height - 1 - y) * stride
      buf.copy(pixels, y * stride, src, src + stride)
    }

    if (offset + bytes > buf.length) throw new Error(`Запись ${i}: обрезана`)
    result.push({ size: width, pixels })
  }

  return result
}

app.whenReady().then(async () => {

  setTimeout(() => {
    console.error('Истекло время генерации')
    app.exit(1)
  }, 60000)

  const svg = readFileSync(SVG, 'utf8')

  const win = new BrowserWindow({
    width: RASTER,
    height: RASTER,
    useContentSize: true,
    frame: false,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: { offscreen: true }
  })

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;padding:0;background:transparent;overflow:hidden}
    svg{display:block;width:${RASTER}px;height:${RASTER}px}
  </style></head><body>${svg}</body></html>`

  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))

  await new Promise((r) => setTimeout(r, 400))

  const shot = await win.webContents.capturePage()
  const big = shot.toPNG()

  if (big.length < 1000) {
    console.error('Не удалось отрисовать SVG - картинка пустая')
    app.exit(1)
    return
  }

  const source = nativeImage.createFromBuffer(big)

  const entries = SIZES.map((size) => {
    const resized = size === RASTER ? source : source.resize({ width: size, height: size, quality: 'best' })
    return { size, bmp: resized.toBitmap() }
  })

  mkdirSync(OUT_DIR, { recursive: true })
  const ico = buildIco(entries)
  writeFileSync(join(OUT_DIR, 'icon.ico'), ico)


  writeFileSync(join(OUT_DIR, 'icon.png'), source.toPNG())



  writeFileSync(join(OUT_DIR, 'discord-icon.png'), source.toPNG())
  console.log('  иконка для Discord: build/discord-icon.png (512x512, имя ассета - aeterna)')


  const cells = entries
    .map(({ size }) => {
      const png = (size === RASTER ? source : source.resize({ width: size, height: size, quality: 'best' })).toPNG()
      return `<figure style="margin:0;text-align:center">
        <img src="data:image/png;base64,${png.toString('base64')}" style="width:${size}px;height:${size}px;image-rendering:pixelated">
        <figcaption style="color:#888;font:11px system-ui;margin-top:6px">${size}px</figcaption>
      </figure>`
    })
    .join('')
  const sheet = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#15151c;padding:18px">
    <div style="display:flex;gap:20px;align-items:flex-end">${cells}</div></body>`
  const sheetWin = new BrowserWindow({
    width: 760,
    height: 340,
    useContentSize: true,
    frame: false,
    show: false,
    backgroundColor: '#15151c'
  })
  await sheetWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(sheet))
  await new Promise((r) => setTimeout(r, 300))
  writeFileSync(join(OUT_DIR, 'icon-preview.png'), (await sheetWin.webContents.capturePage()).toPNG())




  const parsed = parseIco(readFileSync(join(OUT_DIR, 'icon.ico')))

  let sheetHtml = ''
  let mismatch = 0

  parsed.forEach(({ size, pixels }, i) => {
    const original = entries[i]
    const same = Buffer.compare(pixels, original.bmp) === 0
    if (!same) mismatch++

    const img = nativeImage.createFromBitmap(pixels, { width: size, height: size })
    sheetHtml += `<figure style="margin:0;text-align:center">
      <img src="data:image/png;base64,${img.toPNG().toString('base64')}" style="width:${Math.max(size, 24)}px;height:${Math.max(size, 24)}px">
      <figcaption style="color:${same ? '#7fd18a' : '#ff8080'};font:11px system-ui;margin-top:6px">${size}px ${same ? 'верно' : 'ИСКАЖЕНО'}</figcaption>
    </figure>`
  })

  const checkWin = new BrowserWindow({
    width: 700,
    height: 320,
    useContentSize: true,
    frame: false,
    show: false,
    backgroundColor: '#15151c'
  })
  await checkWin.loadURL(
    'data:text/html;charset=utf-8,' +
      encodeURIComponent(
        `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#15151c;padding:18px">
         <div style="display:flex;gap:22px;align-items:flex-end">${sheetHtml}</div></body>`
      )
  )
  await new Promise((r) => setTimeout(r, 300))
  writeFileSync(join(OUT_DIR, 'icon-check.png'), (await checkWin.webContents.capturePage()).toPNG())

  console.log(`Готово: build/icon.ico (${SIZES.join(', ')}), ${(ico.length / 1024).toFixed(1)} КБ`)
  console.log(`Превью: build/icon-preview.png, проверка: build/icon-check.png`)
  if (mismatch) {
    console.error(`ОШИБКА: ${mismatch} из ${entries.length} картинок собраны неверно`)
    app.exit(1)
    return
  }
  console.log('Проверка пройдена: все размеры совпали с оригиналом')

  app.exit(0)
})