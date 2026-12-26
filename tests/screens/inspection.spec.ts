import { t } from '../../src/i18n/ar'
import { PEOPLE, SHARED_NAMES } from '../db/people.ts'
import { unit, type Scene } from '../db/scene.ts'
import type { Page } from '@playwright/test'
import { DESK, expect, openAsScanned, PHONE, signIn, test } from './app.ts'
import { ADDRESS } from './settings.ts'

test.use({ viewport: PHONE })

/** The one button that saves. Its words say what comes next: the result, or the camera again. */
const saveOn = (page: Page) =>
  page.getByRole('button', { name: new RegExp(`^(${t.inspection.submit}|${t.inspection.saveAndNext})$`) })
/** After a pass: the camera again, with what was saved over it. */
async function passed(page: Page) {
  await expect(page).toHaveURL(/\/scan$/)
  await expect(page.getByText(t.scan.savedOk)).toBeVisible()
}

const results = (unit: string) => (s: Scene) =>
  s.sql('select overall_result as result from inspections where equipment_id = $1', [unit])

test('a unit with one answer: pressed twice, saved once', async ({ page, rows }) => {
  const u = await rows((s) => unit(s, { frequency: 'weekly' }))
  await signIn(page, 'inspector')
  await openAsScanned(page, u.id)

  const save = saveOn(page)
  await expect(save).toBeDisabled()
  await page.getByRole('button', { name: t.inspection.ok, exact: true }).click()
  await save.dblclick()

  await passed(page)
  expect(await rows(results(u.id))).toEqual([{ result: 'pass' }])
})

test('a list: a reading out of its limits fails the unit, and the form says so before', async ({ page, rows }) => {
  const u = await rows((s) => unit(s, {}, [{}, { kind: 'number', min: 10, max: 15 }, { kind: 'date' }]))
  await signIn(page, 'inspector')
  await openAsScanned(page, u.id)

  const save = saveOn(page)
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

test('a shared login: the name, the note, the photo and a thing that is missing all arrive', async ({ page, rows }) => {
  const u = await rows((s) => unit(s, {}, [{}, { kind: 'date' }]))
  await signIn(page, 'shared', SHARED_NAMES[0])
  await openAsScanned(page, u.id)

  await page.getByRole('button', { name: t.inspection.notOk, exact: true }).click()
  await page.getByPlaceholder(t.common.notePlaceholder, { exact: true }).fill('dented')
  await page.getByRole('button', { name: t.inspection.missing, exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PICTURE })
  await expect(page.getByRole('button', { name: t.inspection.removePhoto })).toBeVisible()
  await page.locator('textarea').fill('seen from the door')
  await saveOn(page).click()
  await expect(page.getByText(t.inspection.resultFail)).toBeVisible()

  const saved = await rows((s) =>
    s.one('select inspector_name as who, note, photo_url as photo from inspections where equipment_id = $1', [u.id]),
  )
  expect(saved).toEqual({
    who: SHARED_NAMES[0],
    note: 'seen from the door',
    photo: expect.stringMatching(/\/inspection-photos\/.+\.jpg$/),
  })
  expect(
    await rows((s) =>
      s.sql(
        `select a.result, a.value, a.note from inspection_answers a join inspections i on i.id = a.inspection_id
         where i.equipment_id = $1 order by a.item_text_snapshot`,
        [u.id],
      ),
    ),
  ).toEqual([
    { result: 'not_ok', value: null, note: 'dented' },
    { result: 'not_ok', value: null, note: null },
  ])
})

test('a shared login, a unit with one answer: the name and the photo arrive', async ({ page, rows }) => {
  const u = await rows((s) => unit(s))
  await signIn(page, 'shared', SHARED_NAMES[1])
  await openAsScanned(page, u.id)
  await page.getByRole('button', { name: t.inspection.ok, exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PICTURE })
  await expect(page.getByRole('button', { name: t.inspection.removePhoto })).toBeVisible()
  await saveOn(page).click()
  await passed(page)
  expect(
    await rows((s) =>
      s.one('select inspector_name as who, photo_url as photo from inspections where equipment_id = $1', [u.id]),
    ),
  ).toEqual({ who: SHARED_NAMES[1], photo: expect.stringMatching(/\/inspection-photos\/.+\.jpg$/) })
})

test('a wire is not rejected without a reason', async ({ page, rows }) => {
  const u = await rows((s) => unit(s, { category: 'wire' }))
  await signIn(page, 'inspector')
  await openAsScanned(page, u.id)

  const save = saveOn(page)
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

  await saveOn(page).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(saveOn(page)).toBeEnabled()
  expect(await rows(results(u.id))).toEqual([])
})

test('the form does not open from an address, only from a scan', async ({ page, rows }) => {
  const u = await rows((s) => unit(s))
  await signIn(page, 'inspector')
  await page.goto(`/inspect/${u.id}`)
  await expect(page).toHaveURL(/\/scan$/)
})

test('the answer never came back: the same form, sent again, is saved once', async ({ page, rows }) => {
  const u = await rows((s) => unit(s, {}, [{}]))
  await signIn(page, 'inspector')
  await openAsScanned(page, u.id)
  await page.getByRole('button', { name: t.inspection.ok, exact: true }).click()
  // the first one arrives and is saved; only its answer is lost
  await page.route('**/rpc/fn_submit_inspection_once', async (route) => {
    await route.fetch()
    await route.abort()
  }, { times: 1 })
  await saveOn(page).click()

  await expect(page.getByText(t.inspection.unsureTitle)).toBeVisible()
  expect(await rows(results(u.id))).toEqual([{ result: 'pass' }])
  await page.getByRole('button', { name: t.inspection.saveAgain }).click()
  await passed(page)
  expect(await rows(results(u.id))).toEqual([{ result: 'pass' }])
})

test('who may not correct an inspection is not offered it', async ({ browser, rows }) => {
  const u = await rows(async (s) => {
    const made = await unit(s)
    await s.call('inspector', 'fn_submit_equipment_inspection', { p_equipment_id: made.id, p_result: 'ok' })
    return made
  })
  for (const [who, offered] of [['equipmentKeeper', 0], ['corrector', 1]] as const) {
    const page = await browser.newPage({ viewport: DESK, baseURL: ADDRESS })
    await signIn(page, who)
    await page.goto(`/equipment/${u.id}`)
    await expect(page.getByText(PEOPLE.inspector.name)).toBeVisible()
    // a unit itself is never deleted, so this is the inspection's
    await expect(page.getByRole('button', { name: t.common.delete })).toHaveCount(offered)
    await page.close()
  }
})

/** One dot. */
const PICTURE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
