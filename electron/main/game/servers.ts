import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

import { T } from '../util/t'
export const SERVER_NAME = 'aeterna.uno'
export const SERVER_IP = 'aeterna.uno'

type Tag = { id: number; value: unknown }
type Compound = Map<string, Tag>
type ServerList = { type: number; items: unknown[] }

const TAG_END = 0
const TAG_BYTE = 1
const TAG_STRING = 8
const TAG_LIST = 9
const TAG_COMPOUND = 10

class Reader {
  offset = 0

  constructor(private readonly buf: Buffer) {}

  u8(): number {
    const v = this.buf.readUInt8(this.offset)
    this.offset += 1
    return v
  }

  i8(): number {
    const v = this.buf.readInt8(this.offset)
    this.offset += 1
    return v
  }

  u16(): number {
    const v = this.buf.readUInt16BE(this.offset)
    this.offset += 2
    return v
  }

  i16(): number {
    const v = this.buf.readInt16BE(this.offset)
    this.offset += 2
    return v
  }

  i32(): number {
    const v = this.buf.readInt32BE(this.offset)
    this.offset += 4
    return v
  }

  i64(): bigint {
    const v = this.buf.readBigInt64BE(this.offset)
    this.offset += 8
    return v
  }

  f32(): number {
    const v = this.buf.readFloatBE(this.offset)
    this.offset += 4
    return v
  }

  f64(): number {
    const v = this.buf.readDoubleBE(this.offset)
    this.offset += 8
    return v
  }

  string(): string {
    const len = this.u16()
    const v = this.buf.subarray(this.offset, this.offset + len).toString('utf8')
    this.offset += len
    return v
  }

  payload(id: number): unknown {
    switch (id) {
      case TAG_BYTE:
        return this.i8()
      case 2:
        return this.i16()
      case 3:
        return this.i32()
      case 4:
        return this.i64()
      case 5:
        return this.f32()
      case 6:
        return this.f64()
      case 7: {
        const len = this.i32()
        const v = this.buf.subarray(this.offset, this.offset + len)
        this.offset += len
        return v
      }
      case TAG_STRING:
        return this.string()
      case TAG_LIST: {
        const type = this.u8()
        const count = this.i32()

        const items: Tag[] = []
        for (let i = 0; i < count; i++) items.push({ id: type, value: this.payload(type) })
        return { type, items } satisfies ServerList
      }
      case TAG_COMPOUND: {
        const map: Compound = new Map()
        for (;;) {
          const tag = this.named()
          if (!tag) break
          map.set(tag.name, { id: tag.id, value: tag.value })
        }
        return map
      }
      case 11: {
        const len = this.i32()
        const v: number[] = []
        for (let i = 0; i < len; i++) v.push(this.i32())
        return v
      }
      case 12: {
        const len = this.i32()
        const v: bigint[] = []
        for (let i = 0; i < len; i++) v.push(this.i64())
        return v
      }
      default:
        throw new Error(T('Неизвестный NBT-тег {id}', { id }))
    }
  }

  named(): { name: string; id: number; value: unknown } | null {
    const id = this.u8()
    if (id === TAG_END) return null
    const name = this.string()
    return { name, id, value: this.payload(id) }
  }
}

class Writer {
  private readonly parts: Buffer[] = []

  u8(v: number): void {
    const b = Buffer.alloc(1)
    b.writeUInt8(v)
    this.parts.push(b)
  }

  i8(v: number): void {
    const b = Buffer.alloc(1)
    b.writeInt8(v)
    this.parts.push(b)
  }

  u16(v: number): void {
    const b = Buffer.alloc(2)
    b.writeUInt16BE(v)
    this.parts.push(b)
  }

  i16(v: number): void {
    const b = Buffer.alloc(2)
    b.writeInt16BE(v)
    this.parts.push(b)
  }

  i32(v: number): void {
    const b = Buffer.alloc(4)
    b.writeInt32BE(v)
    this.parts.push(b)
  }

  i64(v: bigint): void {
    const b = Buffer.alloc(8)
    b.writeBigInt64BE(v)
    this.parts.push(b)
  }

  f32(v: number): void {
    const b = Buffer.alloc(4)
    b.writeFloatBE(v)
    this.parts.push(b)
  }

  f64(v: number): void {
    const b = Buffer.alloc(8)
    b.writeDoubleBE(v)
    this.parts.push(b)
  }

  string(v: string): void {
    const s = Buffer.from(v, 'utf8')
    this.u16(s.length)
    this.parts.push(s)
  }

  payload(id: number, value: unknown): void {
    switch (id) {
      case TAG_BYTE:
        this.i8(Number(value))
        break
      case 2:
        this.i16(Number(value))
        break
      case 3:
        this.i32(Number(value))
        break
      case 4:
        this.i64(BigInt(value as bigint | number))
        break
      case 5:
        this.f32(Number(value))
        break
      case 6:
        this.f64(Number(value))
        break
      case 7: {
        const b = value as Buffer
        this.i32(b.length)
        this.parts.push(b)
        break
      }
      case TAG_STRING:
        this.string(String(value))
        break
      case TAG_LIST: {
        const list = value as ServerList
        this.u8(list.type)
        this.i32(list.items.length)
        for (const item of list.items) {
          const tag = item as Tag
          this.payload(list.type, tag && 'value' in tag ? tag.value : item)
        }
        break
      }
      case TAG_COMPOUND: {
        const map = value as Compound
        for (const [name, tag] of map) this.named(name, tag.id, tag.value)
        this.u8(TAG_END)
        break
      }
      case 11: {
        const arr = value as number[]
        this.i32(arr.length)
        for (const v of arr) this.i32(v)
        break
      }
      case 12: {
        const arr = value as bigint[]
        this.i32(arr.length)
        for (const v of arr) this.i64(v)
        break
      }
      default:
        throw new Error(T('Неизвестный NBT-тег {id}', { id }))
    }
  }

  named(name: string, id: number, value: unknown): void {
    this.u8(id)
    this.string(name)
    this.payload(id, value)
  }

  finish(): Buffer {
    return Buffer.concat(this.parts)
  }
}

function parseRoot(buf: Buffer): Compound {
  const reader = new Reader(buf)
  const root = reader.named()
  if (!root || root.id !== TAG_COMPOUND) throw new Error(T('Корень servers.dat не является compound'))
  return root.value as Compound
}

function serializeRoot(root: Compound): Buffer {
  const writer = new Writer()
  writer.named('', TAG_COMPOUND, root)
  return writer.finish()
}

function isOurServer(item: unknown): boolean {
  if (!item || typeof item !== 'object' || !('id' in item)) return false
  const tag = item as Tag
  if (tag.id !== TAG_COMPOUND) return false
  const map = tag.value as Compound
  const ip = map.get('ip')
  const name = map.get('name')
  const ipText = ip?.id === TAG_STRING ? String(ip.value).trim().toLowerCase() : ''
  const nameText = name?.id === TAG_STRING ? String(name.value).trim().toLowerCase() : ''
  return ipText === SERVER_IP.toLowerCase() || nameText === SERVER_NAME.toLowerCase()
}

function ourEntry(): Tag {
  const map: Compound = new Map()
  map.set('name', { id: TAG_STRING, value: SERVER_NAME })
  map.set('ip', { id: TAG_STRING, value: SERVER_IP })

  map.set('acceptTextures', { id: TAG_BYTE, value: 1 })
  return { id: TAG_COMPOUND, value: map }
}

function isAlreadyFirst(list: ServerList): boolean {
  if (!list.items.length || !isOurServer(list.items[0])) return false
  const map = (list.items[0] as Tag).value as Compound
  const name = map.get('name')
  const ipTag = map.get('ip')
  const textures = map.get('acceptTextures')


  return (
    name?.id === TAG_STRING &&
    String(name.value) === SERVER_NAME &&
    ipTag?.id === TAG_STRING &&
    String(ipTag.value) === SERVER_IP &&
    textures?.id === TAG_BYTE &&
    Number(textures.value) === 1 &&
    !map.has('icon')
  )
}


export async function ensureAeternaServer(gameDir: string): Promise<void> {
  const file = join(gameDir, 'servers.dat')
  let root: Compound
  try {
    const raw = await readFile(file)
    try {
      root = parseRoot(raw)
    } catch {

      root = parseRoot(gunzipSync(raw))
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn(T('[Aeterna] не удалось прочитать servers.dat:'), err)
      return
    }
    root = new Map()
  }

  const stored = root.get('servers')
  const list: ServerList =
    stored?.id === TAG_LIST
      ? (stored.value as ServerList)
      : { type: TAG_COMPOUND, items: [] }

  if (isAlreadyFirst(list) && list.items.filter(isOurServer).length === 1) return

  const others = list.items.filter((item) => !isOurServer(item))
  const next: ServerList = { type: TAG_COMPOUND, items: [ourEntry(), ...others] }
  root.set('servers', { id: TAG_LIST, value: next })
  await writeFile(file, serializeRoot(root))
}


let watcher: ReturnType<typeof setInterval> | null = null

export function startServerWatcher(gameDir: string): void {
  stopServerWatcher()
  void ensureAeternaServer(gameDir).catch((err) =>
    console.warn(T('[Aeterna] не удалось записать servers.dat:'), err)
  )
  watcher = setInterval(() => {
    void ensureAeternaServer(gameDir).catch((err) =>
      console.warn(T('[Aeterna] не удалось восстановить servers.dat:'), err)
    )
  }, 3_000)
  watcher.unref?.()
}

export function stopServerWatcher(): void {
  if (watcher) clearInterval(watcher)
  watcher = null
}
