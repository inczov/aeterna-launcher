import { T } from '@/lib/t'


const THUMB_W = 64
const THUMB_H = 128
const SCALE = 4


const imageCache = new Map<string, Promise<HTMLImageElement>>()
const thumbCache = new Map<string, string>()

function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(url)
  if (cached) return cached
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => {
      imageCache.delete(url)
      reject(new Error(T('не удалось загрузить {url}', { url })))
    }
    img.src = url
  })
  imageCache.set(url, promise)
  return promise
}

function makeCanvas(
  width: number,
  height: number
): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return [canvas, canvas.getContext('2d')]
}


function normalizeSkin(img: HTMLImageElement): HTMLCanvasElement {
  const [out, ctx] = makeCanvas(64, 64)
  if (!ctx) return out
  ctx.imageSmoothingEnabled = false
  if (img.width === img.height) {
    ctx.drawImage(img, 0, 0, 64, 64)
  } else if (img.width === img.height * 2) {
    ctx.drawImage(img, 0, 0, 64, 32)

    const mirror = (
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      dx: number,
      dy: number
    ): void => {
      ctx.save()
      ctx.scale(-1, 1)
      ctx.drawImage(img, sx, sy, sw, sh, -dx - sw, dy, sw, sh)
      ctx.restore()
    }
    mirror(4, 16, 4, 4, 20, 48)
    mirror(8, 16, 4, 4, 24, 48)
    mirror(0, 20, 4, 12, 24, 52)
    mirror(4, 20, 4, 12, 20, 52)
    mirror(8, 20, 4, 12, 16, 52)
    mirror(12, 20, 4, 12, 28, 52)
    mirror(44, 16, 4, 4, 36, 48)
    mirror(48, 16, 4, 4, 40, 48)
    mirror(40, 20, 4, 12, 40, 52)
    mirror(44, 20, 4, 12, 36, 52)
    mirror(48, 20, 4, 12, 32, 52)
    mirror(52, 20, 4, 12, 44, 52)
  } else {
    throw new Error(T('неизвестный размер скина {width}×{height}', { width: img.width, height: img.height }))
  }
  return out
}


function capeScale(img: HTMLImageElement): number {
  if (img.width === img.height * 2) return img.width / 64
  if (img.width * 17 === img.height * 22) return img.width / 22
  if (img.width * 11 === img.height * 23) return img.width / 46
  throw new Error(T('неизвестный размер плаща {width}×{height}', { width: img.width, height: img.height }))
}


function normalizeCape(img: HTMLImageElement): HTMLCanvasElement {
  const [out, ctx] = makeCanvas(64, 32)
  if (!ctx) return out
  ctx.imageSmoothingEnabled = false
  const scale = capeScale(img)
  ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, img.width / scale, img.height / scale)
  return out
}


export async function renderSkinThumb(skinUrl: string, slim = false): Promise<string> {
  const key = `skin|${skinUrl}|${slim ? 1 : 0}`
  const cached = thumbCache.get(key)
  if (cached) return cached
  const img = await loadImage(skinUrl)
  const tex = normalizeSkin(img)
  const [canvas, ctx] = makeCanvas(THUMB_W, THUMB_H)
  if (!ctx) return ''
  ctx.imageSmoothingEnabled = false

  const u = (
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number
  ): void => {
    ctx.drawImage(tex, sx, sy, sw, sh, dx * SCALE, dy * SCALE, sw * SCALE, sh * SCALE)
  }
  const arm = slim ? 3 : 4
  const armDx = 4 - arm

  u(8, 8, 8, 8, 4, 0)
  u(20, 20, 8, 12, 4, 8)
  u(44, 20, arm, 12, armDx, 8)
  u(36, 52, arm, 12, 12, 8)
  u(4, 20, 4, 12, 4, 20)
  u(20, 52, 4, 12, 8, 20)

  u(40, 8, 8, 8, 4, 0)
  u(20, 36, 8, 12, 4, 8)
  u(44, 36, arm, 12, armDx, 8)
  u(52, 52, arm, 12, 12, 8)
  u(4, 36, 4, 12, 4, 20)
  u(4, 52, 4, 12, 8, 20)
  const result = canvas.toDataURL('image/png')
  thumbCache.set(key, result)
  return result
}


export async function renderCapeThumb(capeUrl: string): Promise<string> {
  const key = `cape|${capeUrl}`
  const cached = thumbCache.get(key)
  if (cached) return cached
  const img = await loadImage(capeUrl)
  const tex = normalizeCape(img)
  const [canvas, ctx] = makeCanvas(THUMB_W, THUMB_H)
  if (!ctx) return ''
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(tex, 1, 1, 10, 16, 7, 24, 50, 80)
  const result = canvas.toDataURL('image/png')
  thumbCache.set(key, result)
  return result
}
