import { t } from '../../src/i18n/ar'
import { unit, type Scene } from '../db/scene.ts'
import { expect, openAsScanned, PHONE, signIn, test } from './app.ts'

test.use({ viewport: PHONE })

const results = (unit: string) => (s: Scene) =>
  s.sql('select overall_result as result from inspections where equipment_id = $1', [unit])

test('a unit with one answer: pressed twice, saved once', async ({ page, rows }) => {
  const u = await rows((s) => unit(s, { frequency: 'weekly' }))
  await signIn(page, 'inspector')
  await openAsScanned(page, u.id)

  const save = page.getByRole('button', { name: t.inspection.submit })
  await expect(save).toBeDisabled()
  await page.getByRole('button', { name: t.inspection.ok, exact: true }).click()
  await save.dblclick()

  await expect(page.getByText(t.inspection.resultPass)).toBeVisible()
  expect(await rows(results(u.id))).toEqual([{ result: 'pass' }])
})

test('a list: a reading out of its limits fails the unit, and the form says so before', async ({ page, rows }) => {
  const u = await rows((s) => unit(s, {}, [{}, { kind: 'number', min: 10, max: 15 }, { kind: 'date' }]))
  await signIn(page, 'inspector')
  await openAsScanned(page, u.id)

  const save = page.getByRole('button', { name: t.inspection.submit })
  await page.getByRole('button', { name: t.inspection.ok, exact: true }).click()
  await page.getByLabel('Item 2').fill('15')
  await expect(page.getByText(t.inspection.outOfRange)).toBeHidden()
  await page.getByLabel('Item 2').fill('15.5')
  await expect(page.getByText(t.inspection.outOfRange)).toBeVisible()
  await expect(save).toBeDisabled()
  await page.getByLabel('Item 3').fill('2099-01-01')
  await save.dblclick()

  await expect(page.getByText(t.inspection.resultFail)).toBeVisible()
  expect(await rows(results(u.id))).toEqual([{ result: 'fail' }])
})

test('a wire is not rejected without a reason', async ({ page, rows }) => {
  const u = await rows((s) => unit(s, { category: 'wire' }))
  await signIn(page, 'inspector')
  await openAsScanned(page, u.id)

  const save = page.getByRole('button', { name: t.inspection.submit })
  await page.getByRole('button', { name: t.inspection.notOk, exact: true }).click()
  await expect(save).toBeDisabled()
  await page.getByLabel(t.inspection.rejectReason).fill('broken strand')
  await save.click()
  await expect(page.getByText(t.outOfService.out)).toBeVisible()
  expect(await rows((s) => s.one('select out_of_service_reason from equipment where id = $1', [u.id]))).toBe(
    'broken strand',
  )
})

test('refused by the server: the form stays, says why, and nothing is saved', async ({ page, rows }) => {
  const u = await rows((s) => unit(s))
  await signIn(page, 'inspector')
  await openAsScanned(page, u.id)
  await page.getByRole('button', { name: t.inspection.ok, exact: true }).click()
  await rows((s) => s.sql('update equipment set is_active = false where id = $1', [u.id]))

  await page.getByRole('button', { name: t.inspection.submit }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('button', { name: t.inspection.submit })).toBeEnabled()
  expect(await rows(results(u.id))).toEqual([])
})

test('the form does not open from an address, only from a scan', async ({ page, rows }) => {
  const u = await rows((s) => unit(s))
  await signIn(page, 'inspector')
  await page.goto(`/inspect/${u.id}`)
  await expect(page).toHaveURL(/\/scan$/)
})
