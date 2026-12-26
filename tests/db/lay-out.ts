import { randomUUID } from 'node:crypto'
import { PEOPLE } from './people.ts'
import { shelf, unit, type Scene } from './scene.ts'

export type Made = Awaited<ReturnType<typeof layOut>>

/** One row of everything, so that an empty answer means "may not see" and never "nothing there". */
export async function layOut(s: Scene) {
  const id = async (text: string, params: unknown[] = []) => (await s.one(text, params)) as string

  const u = await unit(s, {}, [{}])
  const simple = await unit(s)
  const spare = await unit(s)
  const type = await id('select equipment_type_id from equipment where id = $1', [u.id])
  await s.sql("insert into checklist_items (equipment_type_id, item_text) values ($1, 'Old item')", [type])
  const inspection = (await s.call('owner', 'fn_submit_equipment_inspection', {
    p_equipment_id: u.id,
    p_answers: [{ equipment_checklist_item_id: u.items[0], result: 'ok' }],
  })) as string
  await s.sql("insert into holidays (kind, holiday_date) values ('date', '2030-01-01')")

  const goods = await shelf(s, 100)
  const request = async (status: 'pending' | 'approved' | 'done') => {
    const r = (await s.call('owner', 'fn_raise_ppe_request', {
      p_lines: [{ ppe_variant_id: goods.variant, qty: 1 }],
      p_employee_id: goods.employee,
    })) as string
    if (status !== 'pending') await s.call('owner', 'fn_approve_ppe_request', { p_request_id: r })
    if (status === 'done') await s.call('owner', 'fn_complete_ppe_request', { p_request_id: r })
    return r
  }
  const pending = await request('pending')
  const approved = await request('approved')
  const done = await request('done')
  const issue = await id('select issue_id from ppe_requests where id = $1', [done])
  const issueLine = await id('select id from ppe_issue_lines where issue_id = $1', [issue])
  const movement = await id("select id from stock_movements where movement_type = 'in' and ppe_variant_id = $1", [
    goods.variant,
  ])

  const assessment = async () => {
    const a = await id("insert into risk_assessments (title, assessed_by) values ('Test', $1) returning id", [
      PEOPLE.otherAdmin.id,
    ])
    await s.sql(
      `with part as (insert into risk_assessment_sections (assessment_id, title) values ($1, 'Part') returning id)
       insert into risk_assessment_rows (assessment_id, section_id, hazard) select $1, id, 'Hazard' from part`,
      [a],
    )
    return a
  }
  const draft = await assessment()
  const sent = await assessment()
  await s.call('otherAdmin', 'fn_submit_risk_assessment', { p_id: sent })
  const sentAt = await id('select submitted_at::text from risk_assessments where id = $1', [sent])

  const observation = await id(
    "insert into hse_observations (factory, description) values ('F1', 'Test') returning id",
  )
  const permit = await id(
    `insert into work_permits (permit_types, work_description, valid_from, valid_to)
     values ('{hot}', 'Test', now(), now() + interval '4 hours') returning id`,
  )

  const company = await id("insert into waste_companies (name) values ('Test carrier') returning id")
  const pickup = randomUUID()
  await s.call('owner', 'fn_save_waste_pickup', { p_id: pickup, p_seen: null, p_pickup: pickupOf(company) })
  const pickupSeen = await id('select updated_at::text from waste_pickups where id = $1', [pickup])
  await s.sql("insert into storage.objects (bucket_id, name) values ('waste-papers', 'laid-out.pdf')")
  const paper = randomUUID()
  await s.call('owner', 'fn_save_waste_paper', {
    p_id: paper,
    p_seen: null,
    p_paper: {
      company_id: company,
      title: 'Contract',
      version: { id: randomUUID(), file_path: 'laid-out.pdf', file_name: 'c.pdf' },
    },
  })

  const update = await id("insert into app_updates (title, is_published) values ('Unpublished', false) returning id")
  const member = await id('select id from profile_members where profile_id = $1 limit 1', [PEOPLE.shared.id])
  for (const bucket of ['observation-photos', 'waste-forms', 'waste-papers', 'inspection-photos']) {
    await s.sql("insert into storage.objects (bucket_id, name) values ($1, 'seen.jpg')", [bucket])
  }

  return {
    unit: u.id, item: u.items[0], simple: simple.id, spare: spare.id, type, inspection, goods,
    pending, approved, done, issue, issueLine, movement, draft, sent, sentAt, observation, permit,
    company, pickup, pickupSeen, paper, update, member,
  }
}
export const pickupOf = (company: string) => ({
  carrier_id: company,
  picked_on: '2026-12-25',
  factory: 'F1',
  lines: [{ waste_type: 'wood', quantity: 5, unit: 'kg' }],
})
