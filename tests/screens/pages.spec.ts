import type { BrowserContext } from '@playwright/test'
import { t } from '../../src/i18n/ar'
import type { Made } from '../db/lay-out.ts'
import type { Who } from '../db/people.ts'
import { DESK, expect, PHONE, signIn, test } from './app.ts'
import { ADDRESS } from './settings.ts'

/** Every page of the app, with a row to show where it shows one. A new page is added here. */
const PAGES: [path: string, address?: (m: Made) => string][] = [
  ['/'],
  ['/more'],
  ['/scan'],
  ['/gate/GATE-F1'],
  ['/equipment'],
  ['/equipment/:id', (m) => `/equipment/${m.unit}`],
  ['/equipment/labels'],
  ['/equipment/:id/bos', (m) => `/equipment/${m.unit}/bos`],
  ['/equipment/:id/label', (m) => `/equipment/${m.unit}/label`],
  ['/report'],
  ['/risk'],
  ['/risk/:id', (m) => `/risk/${m.draft}`],
  ['/risk/:id/print', (m) => `/risk/${m.sent}/print`],
  ['/observations'],
  ['/observations/new'],
  ['/observations/:id', (m) => `/observations/${m.observation}`],
  ['/observations/:id/edit', (m) => `/observations/${m.observation}/edit`],
  ['/permits'],
  ['/permits/new'],
  ['/permits/:id', (m) => `/permits/${m.permit}`],
  ['/waste'],
  ['/waste/monthly'],
  ['/waste/companies'],
  ['/waste/papers'],
  ['/waste/new'],
  ['/waste/:id', (m) => `/waste/${m.pickup}`],
  ['/store'],
  ['/store/items'],
  ['/store/employees'],
  ['/store/report'],
  ['/store/requests'],
  ['/store/returns'],
  ['/store/requests/:id/form', (m) => `/store/requests/${m.done}/form`],
  ['/store/issues/:id/slip', (m) => `/store/issues/${m.issue}/slip`],
  ['/admin/users'],
  ['/admin/updates'],
  ['/admin/holidays'],
]

/** The pages of each kind of user, beside home and "More", which everybody has. All the others are refused. */
const MAY_OPEN: Partial<Record<Who, string[]>> = {
  inspector: ['/scan', '/gate/GATE-F1', '/equipment', '/equipment/:id', '/equipment/:id/bos'],
  reader: ['/gate/GATE-F1', '/equipment', '/equipment/:id', '/equipment/:id/bos', '/report'],
  storekeeper: [
    '/store',
    '/store/report',
    '/store/requests',
    '/store/returns',
    '/store/requests/:id/form',
    '/store/issues/:id/slip',
  ],
  observer: [
    '/gate/GATE-F1',
    '/observations',
    '/observations/new',
    '/observations/:id',
    '/observations/:id/edit',
    '/permits',
    '/permits/new',
    '/permits/:id',
  ],
  nobody: [],
}

let made: Made
test.beforeAll(async () => {
  made = (await (await fetch(`${ADDRESS}/laid-out.json`)).json()) as Made
})

/**
 * Opens every page, four beside each other, and says which ones let this person in.
 * A page that opens has something on it, and nothing on it went wrong.
 */
async function openAll(context: BrowserContext, who: Who, viewport: typeof PHONE) {
  const opened: string[] = []
  const faults: string[] = []
  const waiting = [...PAGES]
  const tab = async () => {
    const page = await context.newPage()
    await page.setViewportSize(viewport)
    await signIn(page, who)
    let path = ''
    page.on('pageerror', (e) => faults.push(`${path}: ${e.message}`))
    page.on('response', (r) => {
      if (r.url().includes('/rest/v1/') && !r.ok()) faults.push(`${path}: ${r.status()} ${r.url()}`)
    })
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      path = next[0]
      await page.goto(next[1]?.(made) ?? path, { waitUntil: 'networkidle' })
      const main = page.locator('main')
      await expect(main, path).toBeVisible()
      if (await page.getByText(t.errors.forbidden, { exact: true }).count()) continue
      opened.push(path)
      // the scanner has no camera here, and says so
      if (path === '/scan') continue
      if (!(await main.innerText()).trim()) faults.push(`${path}: empty`)
      for (const said of await main.getByRole('alert').allInnerTexts()) faults.push(`${path}: ${said}`)
    }
    await page.close()
  }
  await Promise.all([tab(), tab(), tab(), tab()])
  return { opened: opened.sort(), faults }
}

for (const [size, viewport] of [['phone', PHONE], ['desk', DESK]] as const) {
  for (const who of ['owner', 'admin'] as const) {
    test(`every page opens for the ${who}, on a ${size}`, async ({ context }) => {
      const { opened, faults } = await openAll(context, who, viewport)
      expect(faults).toEqual([])
      expect(opened).toEqual(PAGES.map(([path]) => path).sort())
    })
  }
}

for (const [who, allowed] of Object.entries(MAY_OPEN)) {
  test(`${who}: their pages open and the others say no`, async ({ context }) => {
    const { opened, faults } = await openAll(context, who as Who, PHONE)
    expect(faults).toEqual([])
    expect(opened).toEqual(['/', '/more', ...allowed].sort())
  })
}

test('nobody signed in: every page leads to the sign-in', async ({ page }) => {
  for (const path of ['/', '/equipment', '/store', '/admin/users']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/login$/)
  }
})
