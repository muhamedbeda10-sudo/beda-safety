import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { ALL_PERMISSIONS, PERMISSION_REQUIRES, type Permission } from '../../src/lib/domain.ts'
import { PEOPLE, type Who } from './people.ts'
import { layOut, pickupOf, type Made } from './lay-out.ts'
import { unit, type Scene } from './scene.ts'
import { useDatabase } from './use-database.ts'

/**
 * Who sees and does what, asked of the database itself: a hidden button protects
 * nothing.
 *
 * Every action below is tried by one made-up person for each permission, holding
 * that one and the one it needs, as the Users page gives them; by the owner, an
 * administrator, a stopped administrator, somebody with no permission and
 * somebody who is not signed in. The lists say who it has to work for. Everybody
 * else has to be refused.
 */
const { scene } = useDatabase()

const INSPECTION_SIDE: Permission[] = [
  'inspections.view',
  'inspections.submit',
  'inspections.edit',
  'equipment.manage',
  'equipment.print_labels',
  'reports.view',
]
const STORE_SIDE: Permission[] = [
  'store.view',
  'store.request',
  'store.approve',
  'store.returns',
  'store.stock',
  'store.catalogue',
  'store.employees',
]
const RISK_SIDE: Permission[] = ['risk.view', 'risk.edit', 'risk.approve']
const OBSERVATION_SIDE: Permission[] = ['observations.view', 'observations.edit']
const PERMIT_SIDE: Permission[] = ['permits.view', 'permits.edit']
const WASTE_SIDE: Permission[] = ['waste.view', 'waste.edit', 'waste.docs']

/** Owner and administrators, and whoever holds one of these. */
type Allowed = Permission[] | 'admins' | 'nobody' | 'anyone signed in'

interface Action {
  sql: (m: Made) => [text: string, params?: unknown[]]
  allowed: Allowed
}

/** Who sees the rows of each table and view. */
const SEEN_BY: Record<string, Allowed> = {
  equipment: INSPECTION_SIDE,
  equipment_types: INSPECTION_SIDE,
  equipment_checklist_items: INSPECTION_SIDE,
  checklist_items: INSPECTION_SIDE,
  inspections: INSPECTION_SIDE,
  inspection_answers: INSPECTION_SIDE,

  employees: STORE_SIDE,
  ppe_items: STORE_SIDE,
  ppe_variants: STORE_SIDE,
  ppe_requests: STORE_SIDE,
  ppe_request_lines: STORE_SIDE,
  ppe_issues: STORE_SIDE,
  ppe_issue_lines: STORE_SIDE,
  stock_movements: STORE_SIDE,
  v_stock_levels: STORE_SIDE,
  v_ppe_issue_log: STORE_SIDE,
  v_ppe_request_lines: STORE_SIDE,

  risk_assessments: RISK_SIDE,
  risk_assessment_sections: RISK_SIDE,
  risk_assessment_rows: RISK_SIDE,
  hse_observations: OBSERVATION_SIDE,
  work_permits: PERMIT_SIDE,

  waste_companies: WASTE_SIDE,
  waste_pickups: WASTE_SIDE,
  waste_pickup_lines: WASTE_SIDE,
  // prices and tax details
  waste_papers: ['waste.docs'],
  waste_paper_versions: ['waste.docs'],

  // names and holidays are needed on every page
  profiles: 'anyone signed in',
  profile_members: 'anyone signed in',
  holidays: 'anyone signed in',
  app_updates: 'anyone signed in',

  audit_log: 'admins',
  // the passwords on a shared login: not even for an administrator
  profile_member_secrets: 'nobody',
  // the ids of the saves: only the function that saves looks at them
  inspection_requests: 'nobody',
}

const INSERT = {
  equipment: `insert into equipment (equipment_type_id, qr_code, tag_number, location, frequency, next_due_date)
              values ($1, 'QR-NEW', 'T-NEW', 'F1', 'daily', '2027-01-01')`,
  movement: 'insert into stock_movements (ppe_variant_id, movement_type, qty, done_by) values ($1, $2, $3, auth.uid())',
}
const remove = (table: string, id: keyof Made): Action['sql'] => (m) => [`delete from ${table} where id = $1`, [m[id]]]
const change = (table: string, id: keyof Made, set: string): Action['sql'] => (m) => [
  `update ${table} set ${set} where id = $1`,
  [m[id]],
]
const upload = (bucket: string): Action['sql'] => () => [
  "insert into storage.objects (bucket_id, name) values ($1, 'new.jpg')",
  [bucket],
]
const filesOf = (bucket: string): Action['sql'] => () => [
  'select 1 from storage.objects where bucket_id = $1',
  [bucket],
]

const ACTIONS: Record<string, Action> = {
  ...Object.fromEntries(
    Object.entries(SEEN_BY).map(([table, allowed]) => [
      `see ${table}`,
      { sql: () => [`select 1 from ${table}`], allowed } satisfies Action,
    ]),
  ),
  'see an update that is not published': {
    sql: (m) => ['select 1 from app_updates where id = $1', [m.update]],
    allowed: ['updates.manage'],
  },
  "see somebody else's permissions": {
    sql: () => ['select 1 from profile_permissions where profile_id = $1', [PEOPLE.observer.id]],
    allowed: 'admins',
  },

  // ---------------------------------------------------------------- inspections
  'save an inspection': {
    sql: (m) => ["select fn_submit_equipment_inspection($1, 'ok')", [m.simple]],
    allowed: ['inspections.submit'],
  },
  'save an inspection with an id of its own': {
    sql: (m) => ["select fn_submit_inspection_once(gen_random_uuid(), $1, 'ok')", [m.simple]],
    allowed: ['inspections.submit'],
  },
  'save an inspection by the first version of the call': {
    sql: (m) => ["select fn_submit_simple_inspection($1, 'ok')", [m.simple]],
    allowed: ['inspections.submit'],
  },
  'correct an inspection': {
    sql: (m) => ["select fn_update_inspection($1, 'note')", [m.inspection]],
    allowed: ['inspections.edit'],
  },
  'delete an inspection': {
    sql: (m) => ['select fn_delete_inspection($1)', [m.inspection]],
    allowed: ['inspections.edit'],
  },
  'write an inspection past the function': {
    sql: (m) => [
      "insert into inspections (equipment_id, inspector_id, overall_result) values ($1, auth.uid(), 'pass')",
      [m.simple],
    ],
    allowed: 'nobody',
  },
  'change an inspection past the function': {
    sql: change('inspections', 'inspection', "overall_result = 'fail'"),
    allowed: 'nobody',
  },
  'delete an inspection past the function': { sql: remove('inspections', 'inspection'), allowed: 'nobody' },
  'change an answer': {
    sql: (m) => ["update inspection_answers set result = 'na' where inspection_id = $1", [m.inspection]],
    allowed: 'nobody',
  },
  'add a unit': { sql: (m) => [INSERT.equipment, [m.type]], allowed: ['equipment.manage'] },
  'change a unit': { sql: change('equipment', 'spare', "name = 'x'"), allowed: ['equipment.manage'] },
  'stop a unit': {
    sql: (m) => ['select fn_delete_equipment($1)', [m.spare]],
    allowed: ['equipment.manage'],
  },
  'delete a unit for good': { sql: remove('equipment', 'spare'), allowed: 'nobody' },
  'add an item to a unit': {
    sql: (m) => ["insert into equipment_checklist_items (equipment_id, item_text) values ($1, 'x')", [m.unit]],
    allowed: ['equipment.manage'],
  },
  'change an item of a unit': {
    sql: change('equipment_checklist_items', 'item', "item_text = 'x'"),
    allowed: ['equipment.manage'],
  },
  'add a type of equipment': {
    sql: () => ["insert into equipment_types (name, default_frequency) values ('x', 'daily')"],
    allowed: ['equipment.manage'],
  },
  'change a type of equipment': {
    sql: change('equipment_types', 'type', "name = 'x'"),
    allowed: ['equipment.manage'],
  },
  'add an item to a type': {
    sql: (m) => ["insert into checklist_items (equipment_type_id, item_text) values ($1, 'x')", [m.type]],
    allowed: ['equipment.manage'],
  },
  'change an item of a type': {
    sql: (m) => ["update checklist_items set item_text = 'x' where equipment_type_id = $1", [m.type]],
    allowed: ['equipment.manage'],
  },
  'add a holiday': {
    sql: () => ["insert into holidays (kind, weekday) values ('weekly', 5)"],
    allowed: ['holidays.manage'],
  },
  'take a holiday away': {
    sql: () => ["delete from holidays where holiday_date = '2030-01-01'"],
    allowed: ['holidays.manage'],
  },
  'put up a photo of an inspection': { sql: upload('inspection-photos'), allowed: ['inspections.submit'] },
  'see a photo of an inspection': { sql: filesOf('inspection-photos'), allowed: 'anyone signed in' },

  // ---------------------------------------------------------------- the store
  'raise a request': {
    sql: (m) => [
      "select fn_raise_ppe_request($1, 'employee', $2)",
      [JSON.stringify([{ ppe_variant_id: m.goods.variant, qty: 1 }]), m.goods.employee],
    ],
    allowed: ['store.request'],
  },
  'write a request past the function': {
    sql: (m) => [
      'insert into ppe_requests (employee_id, requested_by) values ($1, auth.uid())',
      [m.goods.employee],
    ],
    allowed: 'nobody',
  },
  'change a request that waits': {
    sql: change('ppe_requests', 'pending', "note = 'x'"),
    allowed: ['store.request'],
  },
  'change a request that was approved': {
    sql: change('ppe_requests', 'approved', "note = 'x'"),
    allowed: 'nobody',
  },
  'approve a request past the function': {
    sql: change('ppe_requests', 'pending', "status = 'approved'"),
    allowed: 'nobody',
  },
  'delete a request that waits': { sql: remove('ppe_requests', 'pending'), allowed: ['store.request'] },
  'delete a request that was approved': { sql: remove('ppe_requests', 'approved'), allowed: ['store.request'] },
  'delete a request that was handed over': { sql: remove('ppe_requests', 'done'), allowed: 'nobody' },
  'change the lines of a request that waits': {
    sql: (m) => ['update ppe_request_lines set qty = 2 where request_id = $1', [m.pending]],
    allowed: ['store.request'],
  },
  'change the lines of a request that was approved': {
    sql: (m) => ['update ppe_request_lines set qty = 2 where request_id = $1', [m.approved]],
    allowed: 'nobody',
  },
  'approve a request': {
    sql: (m) => ['select fn_approve_ppe_request($1)', [m.pending]],
    allowed: ['store.approve'],
  },
  'hand over a request': {
    sql: (m) => ['select fn_complete_ppe_request($1)', [m.approved]],
    allowed: ['store.approve'],
  },
  'reject a request': {
    sql: (m) => ["select fn_close_ppe_request($1, 'x')", [m.pending]],
    allowed: ['store.approve'],
  },
  'take something back': {
    sql: (m) => ["select fn_return_ppe_line($1, 'returned')", [m.issueLine]],
    allowed: ['store.returns'],
  },
  'issue without a request': {
    sql: (m) => [
      'select fn_issue_ppe($1, $2)',
      [m.goods.employee, JSON.stringify([{ ppe_variant_id: m.goods.variant, qty: 1 }])],
    ],
    allowed: 'nobody',
  },
  'write an issue past the function': {
    sql: (m) => ['insert into ppe_issues (employee_id, issued_by) values ($1, auth.uid())', [m.goods.employee]],
    allowed: 'nobody',
  },
  'write a line of an issue past the function': {
    sql: (m) => [
      'insert into ppe_issue_lines (issue_id, ppe_variant_id, qty) values ($1, $2, 1)',
      [m.issue, m.goods.variant],
    ],
    allowed: 'nobody',
  },
  'mark a line returned past the function': {
    sql: change('ppe_issue_lines', 'issueLine', "status = 'returned'"),
    allowed: 'nobody',
  },
  'take in stock': { sql: (m) => [INSERT.movement, [m.goods.variant, 'in', 5]], allowed: ['store.stock'] },
  'correct the stock': {
    sql: (m) => [INSERT.movement, [m.goods.variant, 'adjust', -1]],
    allowed: ['store.stock'],
  },
  'write an issue into the stock by hand': {
    sql: (m) => [INSERT.movement, [m.goods.variant, 'issue', -1]],
    allowed: 'nobody',
  },
  'write a return into the stock by hand': {
    sql: (m) => [INSERT.movement, [m.goods.variant, 'return', 1]],
    allowed: 'nobody',
  },
  "take in stock in somebody else's name": {
    sql: (m) => [
      "insert into stock_movements (ppe_variant_id, movement_type, qty, done_by) values ($1, 'in', 5, $2)",
      [m.goods.variant, PEOPLE.observer.id],
    ],
    allowed: 'nobody',
  },
  'change a movement of the stock': { sql: change('stock_movements', 'movement', 'qty = 99'), allowed: 'nobody' },
  'delete a movement of the stock': { sql: remove('stock_movements', 'movement'), allowed: 'nobody' },
  'add an employee': {
    sql: () => ["insert into employees (name, department) values ('x', 'x')"],
    allowed: ['store.employees'],
  },
  'change an employee': {
    sql: (m) => ["update employees set name = 'x' where id = $1", [m.goods.employee]],
    allowed: ['store.employees'],
  },
  'delete an employee': {
    sql: (m) => ['delete from employees where id = $1', [m.goods.employee]],
    allowed: 'nobody',
  },
  'add a thing to the catalogue': {
    sql: () => ["insert into ppe_items (name) values ('x')"],
    allowed: ['store.catalogue'],
  },
  'change a thing in the catalogue': {
    sql: (m) => ["update ppe_items set name = 'x' where id = $1", [m.goods.item]],
    allowed: ['store.catalogue'],
  },
  'add a size': {
    sql: (m) => ["insert into ppe_variants (ppe_item_id, size_label, sku) values ($1, 'S', 'x')", [m.goods.item]],
    allowed: ['store.catalogue'],
  },
  'change a price': {
    sql: (m) => ['update ppe_variants set unit_price = 1 where id = $1', [m.goods.variant]],
    allowed: ['store.catalogue'],
  },

  // ---------------------------------------------------------------- risk
  'write an assessment': {
    sql: () => ["insert into risk_assessments (title) values ('x')"],
    allowed: ['risk.edit'],
  },
  'change an assessment': { sql: change('risk_assessments', 'draft', "title = 'x'"), allowed: ['risk.edit'] },
  'delete an assessment': { sql: remove('risk_assessments', 'draft'), allowed: ['risk.edit'] },
  'copy an assessment': {
    sql: (m) => ["select fn_copy_risk_assessment($1, 'x')", [m.draft]],
    allowed: ['risk.edit'],
  },
  'add a main point': {
    sql: (m) => ["insert into risk_assessment_sections (assessment_id, title) values ($1, 'x')", [m.draft]],
    allowed: ['risk.edit'],
  },
  'change a hazard': {
    sql: (m) => ["update risk_assessment_rows set hazard = 'x' where assessment_id = $1", [m.draft]],
    allowed: ['risk.edit'],
  },
  'send an assessment': {
    sql: (m) => ['select fn_submit_risk_assessment($1)', [m.draft]],
    allowed: ['risk.edit'],
  },
  'approve an assessment': {
    sql: (m) => ['select fn_approve_risk_assessment($1, $2)', [m.sent, m.sentAt]],
    allowed: ['risk.approve'],
  },
  'return an assessment': {
    sql: (m) => ["select fn_return_risk_assessment($1, $2, 'x')", [m.sent, m.sentAt]],
    allowed: ['risk.approve'],
  },

  // ---------------------------------------------------------------- observations and permits
  'record an observation': {
    sql: () => ["insert into hse_observations (factory, description) values ('F1', 'x')"],
    allowed: ['observations.edit'],
  },
  'change an observation': {
    sql: change('hse_observations', 'observation', "description = 'x'"),
    allowed: ['observations.edit'],
  },
  'delete an observation': { sql: remove('hse_observations', 'observation'), allowed: 'admins' },
  'put up a photo of an observation': { sql: upload('observation-photos'), allowed: ['observations.edit'] },
  'see a photo of an observation': { sql: filesOf('observation-photos'), allowed: OBSERVATION_SIDE },
  'delete a photo of an observation': {
    sql: () => ["delete from storage.objects where bucket_id = 'observation-photos'"],
    allowed: ['observations.edit'],
  },
  'delete a photo of an inspection': {
    sql: () => ["delete from storage.objects where bucket_id = 'inspection-photos'"],
    allowed: 'nobody',
  },
  'issue a permit': {
    sql: () => [
      `insert into work_permits (permit_types, work_description, valid_from, valid_to)
       values ('{hot}', 'x', now(), now() + interval '1 hour')`,
    ],
    allowed: ['permits.edit'],
  },
  'close a permit': { sql: change('work_permits', 'permit', "status = 'closed'"), allowed: ['permits.edit'] },
  'delete a permit': { sql: remove('work_permits', 'permit'), allowed: 'admins' },

  // ---------------------------------------------------------------- waste
  'record a pickup': {
    sql: (m) => [
      'select fn_save_waste_pickup(gen_random_uuid(), null, $1)',
      [JSON.stringify(pickupOf(m.company))],
    ],
    allowed: ['waste.edit'],
  },
  'cancel a pickup': {
    sql: (m) => ["select fn_cancel_waste_pickup($1, $2, 'x')", [m.pickup, m.pickupSeen]],
    allowed: ['waste.edit'],
  },
  'change a pickup past the function': { sql: change('waste_pickups', 'pickup', "note = 'x'"), allowed: 'nobody' },
  'delete a pickup': { sql: remove('waste_pickups', 'pickup'), allowed: 'nobody' },
  'add a waste company': {
    sql: () => ["insert into waste_companies (name) values ('x')"],
    allowed: ['waste.docs'],
  },
  'change a waste company': { sql: change('waste_companies', 'company', "note = 'x'"), allowed: ['waste.docs'] },
  'delete a waste company': { sql: remove('waste_companies', 'company'), allowed: 'nobody' },
  'save a paper of a waste company': {
    sql: (m) => [
      'select fn_save_waste_paper(gen_random_uuid(), null, $1)',
      [JSON.stringify({ company_id: m.company, title: 'x' })],
    ],
    allowed: ['waste.docs'],
  },
  'change a paper past the function': { sql: change('waste_papers', 'paper', "note = 'x'"), allowed: 'nobody' },
  'put up a signed waste form': { sql: upload('waste-forms'), allowed: ['waste.edit'] },
  'see a signed waste form': { sql: filesOf('waste-forms'), allowed: WASTE_SIDE },
  'put up a paper': { sql: upload('waste-papers'), allowed: ['waste.docs'] },
  'see the file of a paper': { sql: filesOf('waste-papers'), allowed: ['waste.docs'] },

  // ---------------------------------------------------------------- people and settings
  'publish an update': {
    sql: () => ["insert into app_updates (title) values ('x')"],
    allowed: ['updates.manage'],
  },
  'change an update': { sql: change('app_updates', 'update', "title = 'x'"), allowed: ['updates.manage'] },
  'delete an update': { sql: remove('app_updates', 'update'), allowed: ['updates.manage'] },
  'give an ordinary person a permission': {
    sql: () => [
      "insert into profile_permissions (profile_id, permission) values ($1, 'store.approve')",
      [PEOPLE.observer.id],
    ],
    allowed: 'admins',
  },
  'stop an ordinary person': {
    sql: () => ['update profiles set is_active = false where id = $1', [PEOPLE.observer.id]],
    allowed: 'admins',
  },
  'add a name to a shared login': {
    sql: () => ["insert into profile_members (profile_id, name) values ($1, 'New Name')", [PEOPLE.shared.id]],
    allowed: 'admins',
  },
  'set the password of a name on a shared login': {
    sql: (m) => ["select fn_set_member_password($1, 'a-test-word')", [m.member]],
    allowed: 'admins',
  },
  'ask whose password this is': {
    sql: () => ["select fn_resolve_member_login('test@example.com', 'x')"],
    allowed: 'nobody',
  },
  'write into the audit log': {
    sql: () => ["insert into audit_log (action, entity) values ('x', 'x')"],
    allowed: 'nobody',
  },
  'wipe the audit log': { sql: () => ['delete from audit_log'], allowed: 'nobody' },
}

type Tried = { name: string; who: Who | { id: string } | null; holds: Permission | null; admin?: true }

/** One person for each permission, and the others the rules speak of. */
async function everyone(s: Scene): Promise<Tried[]> {
  const people: Tried[] = [
    { name: 'owner', who: 'owner', holds: null, admin: true },
    { name: 'admin', who: 'admin', holds: null, admin: true },
    { name: 'stopped admin', who: 'stoppedAdmin', holds: null },
    { name: 'no permission', who: 'nobody', holds: null },
    { name: 'not signed in', who: null, holds: null },
  ]
  for (const holds of ALL_PERMISSIONS) {
    const id = randomUUID()
    await s.sql("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@example.com`])
    for (const permission of new Set([holds, PERMISSION_REQUIRES[holds]])) {
      if (permission) {
        await s.sql('insert into profile_permissions (profile_id, permission) values ($1, $2)', [id, permission])
      }
    }
    people.push({ name: holds, who: { id }, holds })
  }
  return people
}

function may(p: Tried, allowed: Allowed): boolean {
  if (allowed === 'nobody') return false
  if (allowed === 'anyone signed in') return p.who !== null
  return !!p.admin || (allowed !== 'admins' && !!p.holds && allowed.includes(p.holds))
}

/** What a refusal looks like. Any other error is a fault of the test and not an answer. */
const REFUSED = /^FORBIDDEN:|^not allowed$|permission denied for|violates row-level security policy|^IMMUTABLE:/

class Undo extends Error {}

/** Whether it worked. Whatever it did is taken back, so the next person finds the same. */
async function works(s: Scene, p: Tried, [text, params]: [string, unknown[]?]): Promise<boolean> {
  let count = 0
  try {
    await s.undone(async () => {
      count = (await s.as(p.who, text, params)).count
      throw new Undo()
    })
  } catch (e) {
    if (e instanceof Undo) return count > 0
    if (REFUSED.test((e as Error).message)) return false
    throw new Error(`${p.name}: ${(e as Error).message}`)
  }
  return count > 0
}

describe('each action works for whom it should, and for nobody else', () => {
  it.each(Object.entries(ACTIONS))('%s', (_name, action) =>
    scene(async (s) => {
      const people = await everyone(s)
      await s.at('2026-12-26 10:00+03')
      const made = await layOut(s)
      const could: string[] = []
      for (const p of people) if (await works(s, p, action.sql(made))) could.push(p.name)
      expect(could).toEqual(people.filter((p) => may(p, action.allowed)).map((p) => p.name))
    })(),
  )
})

describe('nothing stands outside the lists above', () => {
  // a public store is read past every policy
  it(
    'only the photos of inspections open to who has the link',
    scene(async (s) => {
      expect(await s.sql('select id, public from storage.buckets order by id')).toEqual([
        { id: 'inspection-photos', public: true },
        { id: 'observation-photos', public: false },
        { id: 'waste-forms', public: false },
        { id: 'waste-papers', public: false },
      ])
    }),
  )

  // A policy that opens something beside the actions above shows here. When one was meant to
  // change: read the difference, then `npx vitest run permissions -u`.
  it(
    'the policies are the ones in policies.txt',
    scene(async (s) => {
      const rows = await s.sql(
        `select schemaname || '.' || tablename as on, policyname, cmd, permissive, roles::text as roles,
                regexp_replace(coalesce(qual, '-'), '\\s+', ' ', 'g') as sees,
                regexp_replace(coalesce(with_check, '-'), '\\s+', ' ', 'g') as writes
         from pg_policies order by schemaname, tablename, policyname`,
      )
      const text = rows.map(
        (r) => `${r.on} ${r.cmd} ${r.policyname} ${r.permissive} ${r.roles}\n  using: ${r.sees}\n  check: ${r.writes}`,
      )
      await expect(text.join('\n') + '\n').toMatchFileSnapshot('policies.txt')
    }),
  )

  it(
    'every table and view is in SEEN_BY, so a new one is not forgotten',
    scene(async (s) => {
      const all = await s.sql(
        "select relname as name from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm') order by 1",
      )
      expect(all.map((r) => r.name)).toEqual([...Object.keys(SEEN_BY), 'profile_permissions'].sort())
    }),
  )

  it(
    'every table asks its policies, and every view asks as the person who looks',
    scene(async (s) => {
      expect(
        await s.sql(
          `select relname from pg_class where relnamespace = 'public'::regnamespace
             and ((relkind in ('r', 'p') and not relrowsecurity)
               or (relkind = 'v' and not coalesce(reloptions && array['security_invoker=true', 'security_invoker=on'], false))
               or relkind = 'm')`,
        ),
      ).toEqual([])
    }),
  )

  it(
    'the functions the app may call are these, and each is tried above or only answers a question',
    scene(async (s) => {
      const open = (role: string) =>
        s
          .sql(
            `select distinct proname as name from pg_proc
             where pronamespace = 'public'::regnamespace and has_function_privilege($1, oid, 'execute') order by 1`,
            [role],
          )
          .then((rows) => rows.map((r) => r.name as string))

      const onlyAnswers = [
        'fn_can', 'fn_current_role', 'fn_is_admin', 'fn_is_owner', 'fn_may_manage_role',
        'fn_is_holiday', 'fn_next_due_after', 'fn_next_working_day', 'fn_valid_control_types',
      ]
      // everybody changes their own name, and only that: tried below
      const tried = ['fn_update_my_name']
      const none = {} as Made
      const params = new Proxy(none, { get: () => ({}) })
      for (const { sql } of Object.values(ACTIONS)) {
        const called = /select (fn_\w+)\(/.exec(sql(params)[0])?.[1]
        if (called) tried.push(called)
      }
      const known = new Set([...onlyAnswers, ...tried])
      expect((await open('authenticated')).filter((f) => !known.has(f))).toEqual([])
      expect(await open('anon')).toEqual([
        'fn_is_holiday',
        'fn_next_due_after',
        'fn_next_working_day',
        'fn_valid_control_types',
      ])
    }),
  )
})

describe('owner, administrators and the others', () => {
  const setRole = (s: Scene, who: Who, whom: Who, role: string) =>
    s.as(who, 'update profiles set role = $2 where id = $1', [PEOPLE[whom].id, role])
  const roleOf = (s: Scene, whom: Who) => s.one('select role from profiles where id = $1', [PEOPLE[whom].id])

  it(
    'only the owner makes an administrator or unmakes one',
    scene(async (s) => {
      expect(await s.refusal(setRole(s, 'admin', 'nobody', 'admin'))).toMatch(/row-level security/)
      expect((await setRole(s, 'admin', 'otherAdmin', 'user')).count).toBe(0)
      expect((await setRole(s, 'admin', 'owner', 'user')).count).toBe(0)
      expect([await roleOf(s, 'nobody'), await roleOf(s, 'otherAdmin'), await roleOf(s, 'owner')]).toEqual([
        'user',
        'admin',
        'owner',
      ])

      await setRole(s, 'owner', 'nobody', 'admin')
      await setRole(s, 'owner', 'otherAdmin', 'user')
      expect([await roleOf(s, 'nobody'), await roleOf(s, 'otherAdmin')]).toEqual(['admin', 'user'])
    }),
  )

  it(
    'an administrator does not stop another one, nor the owner',
    scene(async (s) => {
      for (const whom of ['otherAdmin', 'owner'] as const) {
        const tried = await s.as('admin', 'update profiles set is_active = false where id = $1', [PEOPLE[whom].id])
        expect(tried.count).toBe(0)
      }
    }),
  )

  it(
    'nobody makes themselves more than they are',
    scene(async (s) => {
      for (const who of ['inspector', 'storekeeper', 'observer', 'nobody'] as const) {
        expect((await setRole(s, who, who, 'owner')).count).toBe(0)
        const grant = s.as(who, "insert into profile_permissions (profile_id, permission) values ($1, 'risk.approve')", [
          PEOPLE[who].id,
        ])
        expect(await s.refusal(grant)).toMatch(/row-level security/)
      }
    }),
  )

  it(
    'a person sees their own permissions and nobody else’s',
    scene(async (s) => {
      const { rows } = await s.as('inspector', 'select profile_id, permission from profile_permissions order by 2')
      expect(rows).toEqual([
        { profile_id: PEOPLE.inspector.id, permission: 'inspections.submit' },
        { profile_id: PEOPLE.inspector.id, permission: 'inspections.view' },
      ])
    }),
  )

  it(
    'an administrator does not set a password on the login of another one',
    scene(async (s) => {
      const id = await s.one(
        "insert into profile_members (profile_id, name) values ($1, 'On an admin') returning id",
        [PEOPLE.otherAdmin.id],
      )
      const set = (who: Who) => s.call(who, 'fn_set_member_password', { p_member_id: id, p_password: 'a-test-word' })
      expect(await s.refusal(set('admin'))).toBe('FORBIDDEN')
      expect(await s.refusal(set('owner'))).toBeNull()
    }),
  )

  it(
    'nor puts a name on it, nor on the owner’s',
    scene(async (s) => {
      const add = (who: Who, whom: Who) =>
        s.as(who, "insert into profile_members (profile_id, name) values ($1, 'New Name')", [PEOPLE[whom].id])
      expect(await s.refusal(add('admin', 'otherAdmin'))).toMatch(/row-level security/)
      expect(await s.refusal(add('admin', 'owner'))).toMatch(/row-level security/)
      expect(await s.refusal(add('owner', 'admin'))).toBeNull()
    }),
  )

  it(
    'a password on a shared login has six letters at least, and opens nothing once the login is stopped',
    scene(async (s) => {
      const id = await s.one('select id from profile_members where profile_id = $1 limit 1', [PEOPLE.shared.id])
      const set = (word: string) => s.call('admin', 'fn_set_member_password', { p_member_id: id, p_password: word })
      expect(await s.refusal(set('12345'))).toBe('WEAK_PASSWORD')
      await set('123456')
      const whose = () => s.sql("select * from fn_resolve_member_login($1, '123456')", [PEOPLE.shared.email])
      expect(await whose()).toHaveLength(1)
      await s.sql('update profiles set is_active = false where id = $1', [PEOPLE.shared.id])
      expect(await whose()).toHaveLength(0)
    }),
  )

  it(
    'a stopped person does nothing any more, whatever was ticked for them',
    scene(async (s) => {
      const u = await unit(s)
      expect((await s.as('stopped', 'select 1 from equipment')).count).toBe(0)
      const save = s.call('stopped', 'fn_submit_equipment_inspection', { p_equipment_id: u.id, p_result: 'ok' })
      expect(await s.refusal(save)).toBe('FORBIDDEN')
    }),
  )

  it(
    'a new sign-in starts with nothing',
    scene(async (s) => {
      const id = randomUUID()
      await s.sql(
        `insert into auth.users (id, email, raw_user_meta_data)
         values ($1, 'new@example.com', '{"name": "New", "role": "admin"}')`,
        [id],
      )
      expect(await s.one('select role from profiles where id = $1', [id])).toBe('user')
      expect(await s.one('select count(*) from profile_permissions where profile_id = $1', [id])).toBe(0)
    }),
  )

  it(
    'managing users is not something to tick for somebody who is no administrator',
    scene(async (s) => {
      const tick = s.sql("insert into profile_permissions (profile_id, permission) values ($1, 'users.manage')", [
        PEOPLE.nobody.id,
      ])
      await s.refusal(tick)
      expect((await s.as('nobody', "select fn_can('users.manage') as may")).rows[0].may).toBe(false)
    }),
  )

  it(
    'a person changes their own name and nothing else',
    scene(async (s) => {
      await s.call('nobody', 'fn_update_my_name', { p_name: ' New Name ' })
      expect(await s.one("select array_agg(id::text) from profiles where name = 'New Name'")).toEqual([
        PEOPLE.nobody.id,
      ])
      expect(await s.refusal(s.call('stopped', 'fn_update_my_name', { p_name: 'New Name' }))).toBe('FORBIDDEN')
      expect(await s.refusal(s.call(null, 'fn_update_my_name', { p_name: 'New Name' }))).toMatch(/permission denied/)
    }),
  )
})

describe('nobody approves the risk assessment they wrote', () => {
  it(
    'nor who sent it, and none is born approved',
    scene(async (s) => {
      const a = (
        await s.as(
          'admin',
          "insert into risk_assessments (title, approved_at, approved_by, submitted_at) values ('Test', now(), $1, now()) returning *",
          [PEOPLE.owner.id],
        )
      ).rows[0]
      expect([a.approved_at, a.approved_by, a.submitted_at]).toEqual([null, null, null])
      await s.as('admin', "insert into risk_assessment_rows (assessment_id, hazard) values ($1, 'Hazard')", [a.id])
      await s.call('owner', 'fn_submit_risk_assessment', { p_id: a.id })
      const sentAt = await s.one('select submitted_at::text from risk_assessments where id = $1', [a.id])
      const approve = s.call('owner', 'fn_approve_risk_assessment', { p_id: a.id, p_submitted_at: sentAt })
      expect(await s.refusal(approve)).toBe('RISK_OWN')
    }),
  )

  it(
    'not the owner either, and a change after the approval takes it back to writing',
    scene(async (s) => {
      const a = (
        await s.as('owner', "insert into risk_assessments (title) values ('Test') returning id")
      ).rows[0].id as string
      await s.as('admin', "insert into risk_assessment_rows (assessment_id, hazard) values ($1, 'Hazard')", [a])
      await s.call('owner', 'fn_submit_risk_assessment', { p_id: a })
      const sentAt = await s.one('select submitted_at::text from risk_assessments where id = $1', [a])
      const approve = (who: Who) => s.call(who, 'fn_approve_risk_assessment', { p_id: a, p_submitted_at: sentAt })

      expect(await s.refusal(approve('owner'))).toBe('RISK_OWN')
      expect(await s.refusal(approve('admin'))).toBe('RISK_OWN')
      expect(await s.refusal(approve('otherAdmin'))).toBeNull()

      const byHand = s.as('owner', 'update risk_assessments set approved_by = null where id = $1', [a])
      expect(await s.refusal(byHand)).toBe('RISK_STEPS')
      await s.as('admin', "update risk_assessment_rows set hazard = 'Other' where assessment_id = $1", [a])
      expect(await s.one('select approved_at from risk_assessments where id = $1', [a])).toBeNull()
    }),
  )
})
