import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { t } from '../../src/i18n/ar'
import { DESK, PHONE, expect, signIn, test } from './app.ts'

test.use({ viewport: DESK })

/** Fills in the form of a new unit, of the kind "other", and saves it. */
async function add(page: Page, tag: string, frequency: string, more: () => Promise<unknown> = async () => {}) {
  await page.goto('/equipment')
  await page.getByRole('button', { name: t.equipment.addEquipment }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel(t.equipment.code).fill(tag)
  await form.getByLabel(t.equipment.name).fill('Test unit')
  await form.getByLabel(t.equipment.frequencyLabel).selectOption(frequency)
  await more()
  await form.getByRole('button', { name: t.common.save, exact: true }).click()
  await expect(page).toHaveURL(/\/equipment\/[0-9a-f-]{36}/)
}

test('the first date of a new unit is counted from the day in Riyadh', async ({ page, rows }) => {
  // Friday 25 December, 01:30 in Riyadh; still Thursday where this browser stands
  await page.clock.setFixedTime('2026-12-24T22:30:00Z')
  await signIn(page, 'admin')
  const due = (tag: string) => rows((s) => s.one('select next_due_date from equipment where tag_number = $1', [tag]))

  const [daily, weekly] = [randomUUID(), randomUUID()]
  await add(page, daily, 'daily')
  expect(await due(daily)).toBe('2026-12-25')
  await add(page, weekly, 'weekly', () =>
    page.getByRole('dialog').getByLabel(t.equipment.showOnWeekday).selectOption('0'),
  )
  expect(await due(weekly)).toBe('2026-12-27')

  const [biweekly, monthly] = [randomUUID(), randomUUID()]
  await add(page, biweekly, 'biweekly', () =>
    page.getByRole('dialog').getByLabel(t.equipment.showOnWeekday).selectOption('1'),
  )
  expect(await due(biweekly)).toBe('2026-12-28')
  await add(page, monthly, 'monthly', async () => {
    const day = (n: string) => page.getByRole('dialog').getByRole('button', { name: n, exact: true })
    await day('25').click() // today's is chosen already
    await day('28').click()
  })
  expect(await due(monthly)).toBe('2026-12-28')
})

for (const [size, viewport] of [['phone', PHONE], ['desk', DESK]] as const) {
  test(`${size}: after a new unit the label opens for who may print it, and the unit itself for who may not`, async ({ page }) => {
    await page.setViewportSize(viewport)
    for (const [who, address] of [['admin', /\/label$/], ['equipmentKeeper', /\/equipment\/[0-9a-f-]{36}$/]] as const) {
      const tag = randomUUID()
      await signIn(page, who)
      await add(page, tag, 'daily')
      await expect(page).toHaveURL(address)
      await expect(page.locator('main').getByText(tag).first()).toBeVisible()
      await expect(page.getByText(t.errors.forbidden)).toHaveCount(0)
    }
  })
}
