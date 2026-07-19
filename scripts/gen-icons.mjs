/**
 * Generates the PWA icons (PNG) without any image dependencies:
 * a teal tile with a bold white check mark, rendered per-pixel and
 * encoded as PNG by hand (zlib for IDAT).
 */
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')
mkdirSync(outDir, { recursive: true })

// ---------- minimal PNG encoder ----------

const crcTable = new Int32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  crcTable[n] = c
}

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typeAndData))
  return Buffer.concat([len, typeAndData, crc])
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  const raw = Buffer.alloc(height * (1 + width * 4))
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0 // filter: none
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4)
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// ---------- drawing ----------

const TEAL = [14, 46, 107] // LinkMisr navy #0e2e6b
const WHITE = [255, 255, 255]

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax
  const aby = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby)))
  const cx = ax + t * abx
  const cy = ay + t * aby
  return Math.hypot(px - cx, py - cy)
}

const smooth = (edge, x) => Math.max(0, Math.min(1, (edge - x) / 1.5 + 0.5))

function drawIcon(size, { maskable }) {
  const s = size / 512
  // check mark geometry in 512-space
  const segs = [
    [140, 268, 222, 350],
    [222, 350, 372, 172],
  ]
  const thickness = 34 * s
  // maskable icons must bleed to the edge; regular ones get rounded corners
  const radius = maskable ? 0 : 512 * 0.22 * s

  const rgba = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5
      const py = y + 0.5

      // rounded-rect alpha
      let alpha = 1
      if (radius > 0) {
        const dx = Math.max(radius - px, px - (size - radius), 0)
        const dy = Math.max(radius - py, py - (size - radius), 0)
        if (dx > 0 && dy > 0) {
          alpha = smooth(radius, Math.hypot(dx - radius, dy - radius) + radius) // outside corner circle
          const d = Math.hypot(dx, dy)
          alpha = smooth(radius, d)
        }
      }

      // white check coverage
      let d = Infinity
      for (const [ax, ay, bx, by] of segs) {
        d = Math.min(d, distToSegment(px, py, ax * s, ay * s, bx * s, by * s))
      }
      const w = smooth(thickness / 2, d)

      const r = TEAL[0] + (WHITE[0] - TEAL[0]) * w
      const g = TEAL[1] + (WHITE[1] - TEAL[1]) * w
      const b = TEAL[2] + (WHITE[2] - TEAL[2]) * w

      const i = (y * size + x) * 4
      rgba[i] = Math.round(r)
      rgba[i + 1] = Math.round(g)
      rgba[i + 2] = Math.round(b)
      rgba[i + 3] = Math.round(alpha * 255)
    }
  }
  return encodePng(size, size, rgba)
}

writeFileSync(join(outDir, 'icon-192.png'), drawIcon(192, { maskable: false }))
writeFileSync(join(outDir, 'icon-512.png'), drawIcon(512, { maskable: false }))
writeFileSync(join(outDir, 'icon-512-maskable.png'), drawIcon(512, { maskable: true }))
console.log('icons written to', outDir)
