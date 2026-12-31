

import { PNG } from 'pngjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const W = 320
const H = 180

function mulberry32(seed) {
  return function rand() {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20261111)

const png = new PNG({ width: W, height: H })

function px(x, y, r, g, b, a = 255) {
  const xi = Math.round(x)
  const yi = Math.round(y)
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return
  const i = (yi * W + xi) * 4
  png.data[i] = r
  png.data[i + 1] = g
  png.data[i + 2] = b
  png.data[i + 3] = a
}

const mix = (c1, c2, t) => [
  Math.round(c1[0] + (c2[0] - c1[0]) * t),
  Math.round(c1[1] + (c2[1] - c1[1]) * t),
  Math.round(c1[2] + (c2[2] - c1[2]) * t)
]

const SKY_TOP = [243, 246, 250]
const SKY_LOW = [214, 221, 230]
for (let y = 0; y < H; y++) {
  const t = Math.min(1, y / (H * 0.72))
  const c = mix(SKY_TOP, SKY_LOW, t * t)
  for (let x = 0; x < W; x++) px(x, y, c[0], c[1], c[2])
}

function spruce(x, baseY, height, width, dark, snow) {
  const base = Math.round(baseY)
  const top = base - Math.round(height)
  for (let y = top; y < base; y++) {
    const row = (y - top) / (base - top)

    const half = Math.floor((row * width) / 4) * 2
    const branch = (y - top) % 5
    for (let dx = -half; dx <= half; dx++) {

      if (branch === 0 && Math.abs(dx) >= half - 1) continue

      const lit = dx < 0 ? 0.55 : dx === 0 ? 0.3 : 0.12
      const c = mix(dark, snow, lit)
      px(x + dx, y, c[0], c[1], c[2])
    }
  }

  for (let y = base - 5; y < base + 2; y++) px(x, y, dark[0] - 8, dark[1] - 8, dark[2] - 6)
}

function fog(amount) {
  const FOG = [235, 240, 246]
  for (let y = 0; y < H; y++) {
    const low = y > H * 0.45 ? (y - H * 0.45) / (H * 0.55) : 0
    const a = Math.min(1, amount + low * 0.55)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const c = mix([png.data[i], png.data[i + 1], png.data[i + 2]], FOG, a)
      png.data[i] = c[0]
      png.data[i + 1] = c[1]
      png.data[i + 2] = c[2]
    }
  }
}

function layer(baseY, count, minH, maxH, dark, snow, seedShift) {
  for (let i = 0; i < count; i++) {
    const r = mulberry32(1000 + seedShift * 97 + i * 13)()
    const x = Math.floor(r * W)
    const h = Math.floor(minH + r * (maxH - minH))
    const w = Math.floor(h * (0.42 + r * 0.16))
    spruce(x, baseY + (r > 0.6 ? 3 : 0), h, w, dark, snow)
  }
}

layer(H * 0.72, 16, 26, 44, [188, 196, 206], [225, 231, 238], 1)
fog(0.62)

layer(H * 0.78, 13, 38, 62, [168, 178, 190], [222, 229, 238], 2)
fog(0.44)

layer(H * 0.86, 10, 52, 84, [140, 152, 166], [215, 224, 235], 3)
fog(0.28)

layer(H * 0.95, 8, 66, 104, [104, 116, 132], [205, 216, 230], 4)
fog(0.14)

for (let y = Math.floor(H * 0.9); y < H; y++) {
  const t = (y - H * 0.9) / (H * 0.1)
  const c = mix([214, 221, 230], [245, 248, 252], t)
  for (let x = 0; x < W; x++) {

    const edge = Math.floor(Math.sin(x * 0.19) * 2 + Math.sin(x * 0.07) * 3)
    if (y >= H * 0.9 + edge) px(x, y, c[0], c[1], c[2])
  }
}

for (let band = 0; band < 5; band++) {
  const y0 = Math.floor(H * (0.42 + band * 0.11))
  const h = 10 + band * 4
  for (let y = y0; y < y0 + h && y < H; y++) {
    const a = 0.1 + band * 0.045
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const c = mix([png.data[i], png.data[i + 1], png.data[i + 2]], [246, 249, 252], a)
      png.data[i] = c[0]
      png.data[i + 1] = c[1]
      png.data[i + 2] = c[2]
    }
  }
}

spruce(30, H * 1.06, 158, 82, [44, 52, 64], [196, 208, 224])
spruce(84, H * 1.03, 124, 64, [58, 68, 82], [204, 214, 228])
spruce(300, H * 1.02, 108, 56, [74, 86, 100], [210, 219, 231])

for (let i = 0; i < 260; i++) {
  const x = Math.floor(rand() * W)
  const y = Math.floor(rand() * H)
  px(x, y, 255, 255, 255, 120 + Math.floor(rand() * 100))
}

const out = resolve(process.argv[2] ?? 'src/assets/fog-world.png')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, PNG.sync.write(png))
console.log('готово:', out, W + 'x' + H)
