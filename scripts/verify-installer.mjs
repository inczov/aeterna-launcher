import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { load } from 'js-yaml'

const dir = process.argv[2] || 'dist'
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const meta = load(readFileSync(join(dir, 'latest.yml'), 'utf8'))
const name = `Aeterna-Setup-${version}.exe`
assert.equal(meta.version, version)
assert.equal(meta.path, name)
const asset = meta.files.find(file => file.url === name)
const exe = readFileSync(join(dir, name))
assert.equal(exe.length, asset.size, 'Incomplete installer')
assert.equal(createHash('sha512').update(exe).digest('base64'), asset.sha512)
assert.equal(meta.sha512, asset.sha512)

// This unsigned NSIS target excludes the first 512 bytes and final CRC field.
const start = exe.indexOf(Buffer.from('efbeadde4e756c6c736f6674496e7374','hex')) - 4
assert.ok(start >= 512, 'Missing NSIS header')
const end = start + exe.readUInt32LE(start + 24)
assert.equal(end, exe.length, 'Unexpected NSIS payload length')
assert.equal(crc32(exe.subarray(512, end - 4)), exe.readUInt32LE(end - 4), 'NSIS CRC mismatch')
console.log(name, exe.length, 'bytes verified')
