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

test('who only looks at the store is offered nothing to decide', async ({ page, rows }) => {
  const no = await rows(async (s) => {
    const g = await shelf(s, 10)
    const id = await s.call('storekeeper', 'fn_raise_ppe_request', {
      p_lines: [{ ppe_variant_id: g.variant, qty: 4 }],
      p_employee_id: g.employee,
    })
    return s.one('select doc_no from ppe_requests where id = $1', [id])
  })
  await signIn(page, 'storeViewer')
  await page.goto('/store/requests')
  await page.getByRole('button', { name: new RegExp(`^#${no}\\b`) }).click()
  await expect(page.getByRole('link', { name: t.requests.printForm })).toBeVisible()
  for (const name of [t.requests.approve, t.requests.reject, t.common.edit, t.common.delete, t.requests.newTitle]) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  }
})

test('the second press on what closes a window does not reach the page under it', async ({ page }) => {
  await signIn(page, 'storekeeper')
  await page.goto('/store/requests')
  await page.getByRole('button', { name: t.requests.newTitle }).click()
  const close = page.getByRole('dialog').getByRole('button', { name: t.common.close })
  const box = (await close.boundingBox())!
  // something to press, all over the page under the window
  await page.evaluate(() => {
    const under = document.createElement('button')
    under.id = 'under'
    under.style.cssText = 'position:fixed;inset:0;z-index:45'
    under.onclick = () => (under.dataset.pressed = String(Number(under.dataset.pressed ?? 0) + 1))
    document.body.append(under)
  })
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.dblclick(x, y)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('#under')).not.toHaveAttribute('data-pressed')
  // anywhere else a press counts at once
  await page.mouse.click(x - 200, y + 200)
  await expect(page.locator('#under')).toHaveAttribute('data-pressed', '1')
})
