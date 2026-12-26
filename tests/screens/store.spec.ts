import { t } from '../../src/i18n/ar'
import { shelf } from '../db/scene.ts'
import { DESK, expect, signIn, test } from './app.ts'

test.use({ viewport: DESK })

test('a request: approved and handed over, each pressed twice, goes out once', async ({ page, rows }) => {
  const { variant, employee, id, no } = await rows(async (s) => {
    const g = await shelf(s, 10)
    const id = await s.call('storekeeper', 'fn_raise_ppe_request', {
      p_lines: [{ ppe_variant_id: g.variant, qty: 4 }],
      p_employee_id: g.employee,
    })
    return { ...g, id, no: await s.one('select doc_no from ppe_requests where id = $1', [id]) }
  })
  const inStock = () =>
    rows((s) => s.one('select current_qty from v_stock_levels where variant_id = $1', [variant]))
  const status = () => rows((s) => s.one('select status from ppe_requests where id = $1', [id]))

  await signIn(page, 'storekeeper')
  let asked = 0
  page.on('dialog', (d) => {
    asked += 1
    // the first question about handing over is answered with no
    void (asked === 1 ? d.dismiss() : d.accept())
  })
  await page.goto('/store/requests')
  await page.getByRole('button', { name: new RegExp(`^#${no}\\b`) }).click()

  await page.getByRole('button', { name: t.requests.approve, exact: true }).dblclick()
  const handOver = page.getByRole('button', { name: t.requests.markDone, exact: true })
  await expect(handOver).toBeEnabled()
  expect(await status()).toBe('approved')
  expect(await inStock()).toBe(10)

  if (asked === 0) await handOver.click()
  expect(await status()).toBe('approved')

  await handOver.dblclick()
  await expect(handOver).toBeHidden()
  expect(await status()).toBe('done')
  expect(await inStock()).toBe(6)
  expect(await rows((s) => s.one('select count(*) from ppe_issues where employee_id = $1', [employee]))).toBe(1)
})
