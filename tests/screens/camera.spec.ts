import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import QRCode from 'qrcode'
import { t } from '../../src/i18n/ar'
import { unit } from '../db/scene.ts'
import { expect, PHONE, signIn, test } from './app.ts'

const CODE = 'QR-CAMERA'
const folder = join(import.meta.dirname, '../../node_modules/.cache')
const film = join(folder, 'safety-test-camera.y4m')

test.use({
  viewport: PHONE,
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${film}`,
    ],
  },
})

test.beforeAll(() => {
  mkdirSync(folder, { recursive: true })
  writeFileSync(film, filmOf(CODE))
})

test('the code of a unit, in front of the camera, opens its form', async ({ page, rows }) => {
  const u = await rows((s) => unit(s, { qr_code: CODE }))
  await signIn(page, 'inspector')
  await page.goto('/scan')
  await expect(page).toHaveURL(new RegExp(`/inspect/${u.id}$`), { timeout: 20_000 })
  await expect(page.getByRole('button', { name: t.inspection.saveAndNext })).toBeVisible()
})

/** A short film of nothing but this code, for the made-up camera. */
function filmOf(text: string): Buffer {
  const { modules } = QRCode.create(text)
  const [width, height, dot] = [640, 480, 12]
  const [left, top] = [(width - modules.size * dot) >> 1, (height - modules.size * dot) >> 1]
  const light = Buffer.alloc(width * height, 235)
  for (let y = 0; y < modules.size * dot; y++) {
    for (let x = 0; x < modules.size * dot; x++) {
      if (modules.get(Math.floor(y / dot), Math.floor(x / dot))) light[(y + top) * width + x + left] = 16
    }
  }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), light, Buffer.alloc((width * height) / 2, 128)])
  return Buffer.concat([
    Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420\n`),
    ...Array<Buffer>(10).fill(frame),
  ])
}
