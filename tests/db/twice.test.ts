import { randomUUID } from 'node:crypto'
import type pg from 'pg'
import { describe, expect, it } from 'vitest'
import { PEOPLE, type Who } from './people.ts'
import { shelf, Scene, unit } from './scene.ts'
import { useDatabase } from './use-database.ts'

/** The same thing pressed twice, two people at the same moment, and the stock that has to stay right. */
const { scene, connect } = useDatabase()

type Shelf = Awaited<ReturnType<typeof shelf>>
const stock = (s: Scene, g: Shelf) => s.one('select current_qty from v_stock_levels where variant_id = $1', [g.variant])
const raise = (s: Scene, g: Shelf, qty: number) =>
  s.call('storekeeper', 'fn_raise_ppe_request', {
    p_lines: [{ ppe_variant_id: g.variant, qty }],
    p_employee_id: g.employee,
  }) as Promise<string>
const approve = (s: Scene, id: string) => s.call('storekeeper', 'fn_approve_ppe_request', { p_request_id: id })
const handOver = (s: Scene, id: string) => s.call('storekeeper', 'fn_complete_ppe_request', { p_request_id: id })
const close = (s: Scene, id: string) => s.call('storekeeper', 'fn_close_ppe_request', { p_request_id: id })
const takeBack = (s: Scene, line: string, how = 'returned') =>
  s.call('storekeeper', 'fn_return_ppe_line', { p_line_id: line, p_status: how })
const adjust = (s: Scene, g: Shelf, qty: number, who: Who = 'storekeeper') =>
  s.as(who, "insert into stock_movements (ppe_variant_id, movement_type, qty, done_by) values ($1, 'adjust', $2, $3)", [
    g.variant,
    qty,
    PEOPLE[who].id,
  ])

const NEW_PERMIT = `insert into work_permits (permit_types, work_description, issued_on, valid_from, valid_to)
  values ('{hot}', 'Test', '2026-12-26', '2026-12-26 08:00+03', '2026-12-26 12:00+03') returning id, permit_no`

describe('the stock is what its movements add up to', () => {
  it(
    'a request takes nothing until it is handed over, and then exactly its number',
    scene(async (s) => {
      const g = await shelf(s, 10)
      const id = await raise(s, g, 4)
      expect(await stock(s, g)).toBe(10)
      await approve(s, id)
      expect(await stock(s, g)).toBe(10)
      const issue = await handOver(s, id)
      expect(await stock(s, g)).toBe(6)

      const line = await s.one('select id from ppe_issue_lines where issue_id = $1', [issue])
      await takeBack(s, line)
      expect(await stock(s, g)).toBe(10)
    }),
  )

  it.each(['damaged', 'lost'])('what comes back %s is not put on the shelf', (how) =>
    scene(async (s) => {
      const g = await shelf(s, 10)
      const id = await raise(s, g, 4)
      await approve(s, id)
      const issue = await handOver(s, id)
      await takeBack(s, await s.one('select id from ppe_issue_lines where issue_id = $1', [issue]), how)
      expect(await stock(s, g)).toBe(6)
    })(),
  )

  it(
    'what was approved is held: the next request gets only what is left',
    scene(async (s) => {
      const g = await shelf(s, 10)
      const first = await raise(s, g, 7)
      const second = await raise(s, g, 4)
      await approve(s, first)
      expect(await s.refusal(approve(s, second))).toBe('INSUFFICIENT_STOCK')
      // cancelling the first one lets go of it
      await close(s, first)
      expect(await s.refusal(approve(s, second))).toBeNull()
    }),
  )

  it(
    'goes down to zero and never under it',
    scene(async (s) => {
      const g = await shelf(s, 10)
      expect(await s.refusal(adjust(s, g, -11))).toBe('STOCK_NEGATIVE')
      await adjust(s, g, -10)
      expect(await stock(s, g)).toBe(0)
    }),
  )

  it(
    'a movement is never changed or deleted, by the database’s own hand neither',
    scene(async (s) => {
      const g = await shelf(s, 10)
      for (const attempt of ['update stock_movements set qty = 99', 'delete from stock_movements']) {
        expect(await s.refusal(s.undone(async () => void (await s.sql(attempt))))).toBe('IMMUTABLE')
      }
      expect(await stock(s, g)).toBe(10)
    }),
  )
})

describe('pressed a second time', () => {
  it(
    'a request is approved, handed over and closed once',
    scene(async (s) => {
      const g = await shelf(s, 10)
      const id = await raise(s, g, 4)
      await approve(s, id)
      expect(await s.refusal(approve(s, id))).toBe('BAD_STATUS')
      await handOver(s, id)
      expect(await s.refusal(handOver(s, id))).toBe('BAD_STATUS')
      expect(await s.refusal(close(s, id))).toBe('BAD_STATUS')
      expect(await stock(s, g)).toBe(6)
      expect(await s.one('select count(*) from ppe_issues where employee_id = $1', [g.employee])).toBe(1)
    }),
  )

  it(
    'a thing is taken back once',
    scene(async (s) => {
      const g = await shelf(s, 10)
      const id = await raise(s, g, 4)
      await approve(s, id)
      const issue = await handOver(s, id)
      const line = await s.one('select id from ppe_issue_lines where issue_id = $1', [issue])
      await takeBack(s, line)
      expect(await s.refusal(takeBack(s, line))).toBe('ALREADY_CLOSED')
      expect(await s.refusal(takeBack(s, line, 'lost'))).toBe('ALREADY_CLOSED')
      expect(await stock(s, g)).toBe(10)
    }),
  )

  it(
    'an assessment is sent once and approved once',
    scene(async (s) => {
      const id = (await s.as('admin', "insert into risk_assessments (title) values ('Test') returning id")).rows[0].id
      await s.as('admin', "insert into risk_assessment_rows (assessment_id, hazard) values ($1, 'Hazard')", [id])
      const send = () => s.call('admin', 'fn_submit_risk_assessment', { p_id: id })
      await send()
      expect(await s.refusal(send())).toBe('RISK_CHANGED')
      const at = await s.one('select submitted_at::text from risk_assessments where id = $1', [id])
      const yes = () => s.call('owner', 'fn_approve_risk_assessment', { p_id: id, p_submitted_at: at })
      await yes()
      expect(await s.refusal(yes())).toBe('RISK_CHANGED')
    }),
  )

  it(
    'a pickup of waste is one record',
    scene(async (s) => {
      const company = await s.one("insert into waste_companies (name) values ('Test carrier') returning id")
      const id = randomUUID()
      const save = () =>
        s.call('owner', 'fn_save_waste_pickup', {
          p_id: id,
          p_seen: null,
          p_pickup: {
            form_id: '10000000-0000-4000-8000-000000000000',
            carrier_id: company,
            picked_on: '2026-12-01',
            factory: 'F1',
            lines: [{ waste_type: 'wood', quantity: 5, unit: 'kg' }],
          },
        })
      expect(await save()).toBe(id)
      expect(await save()).toBe(id)
      expect(await s.one('select count(*) from waste_pickups')).toBe(1)
      expect(await s.one('select sum(quantity)::text from waste_pickup_lines')).toBe('5.000')
    }),
  )
})

describe('somebody else was there in between', () => {
  it(
    'a pickup that was changed meanwhile is neither saved over nor cancelled',
    scene(async (s) => {
      const company = await s.one("insert into waste_companies (name) values ('Test carrier') returning id")
      const id = randomUUID()
      const save = (who: Who, seen: string | null, note: string) =>
        s.call(who, 'fn_save_waste_pickup', {
          p_id: id,
          p_seen: seen,
          p_pickup: {
            form_id: randomUUID(),
            carrier_id: company,
            picked_on: '2026-12-01',
            factory: 'F1',
            note,
            lines: [{ waste_type: 'wood', quantity: 5, unit: 'kg' }],
          },
        })
      const stamp = () => s.one('select updated_at::text from waste_pickups where id = $1', [id])
      await save('owner', null, 'first')
      const seen = await stamp()
      await save('admin', seen, 'second')
      expect(await s.refusal(save('owner', seen, 'third'))).toBe('WASTE_CHANGED')
      const cancel = s.call('owner', 'fn_cancel_waste_pickup', { p_id: id, p_seen: seen, p_reason: 'x' })
      expect(await s.refusal(cancel)).toBe('WASTE_CHANGED')
      expect(await s.one('select note from waste_pickups where id = $1', [id])).toBe('second')
    }),
  )

  it(
    'an assessment sent again is not approved by who read the one before',
    scene(async (s) => {
      const id = (await s.as('admin', "insert into risk_assessments (title) values ('Test') returning id")).rows[0].id
      await s.as('admin', "insert into risk_assessment_rows (assessment_id, hazard) values ($1, 'Hazard')", [id])
      const sentAt = async (at: string) => {
        await s.at(at)
        await s.call('admin', 'fn_submit_risk_assessment', { p_id: id })
        return s.one('select submitted_at::text from risk_assessments where id = $1', [id])
      }
      const first = await sentAt('2026-12-26 10:00+03')
      await s.as('admin', "update risk_assessment_rows set hazard = 'Other' where assessment_id = $1", [id])
      await sentAt('2026-12-26 11:00+03')
      const approve = s.call('owner', 'fn_approve_risk_assessment', { p_id: id, p_submitted_at: first })
      expect(await s.refusal(approve)).toBe('RISK_CHANGED')
    }),
  )

  it(
    'what was handed over keeps the price of that day, and a permit its number',
    scene(async (s) => {
      const g = await shelf(s, 10)
      const id = await raise(s, g, 4)
      await approve(s, id)
      const issue = await handOver(s, id)
      await s.sql('update ppe_variants set unit_price = 99 where id = $1', [g.variant])
      expect(await s.one('select unit_price::text from ppe_issue_lines where issue_id = $1', [issue])).toBe('25.00')

      const permit = (await s.as('observer', NEW_PERMIT)).rows[0]
      const changed = await s.as('observer', "update work_permits set permit_no = 'x', seq = 99 where id = $1 returning *", [
        permit.id,
      ])
      expect(changed.rows[0].permit_no).toBe(permit.permit_no)
    }),
  )
})

describe('an inspection sent again because its answer never came back', () => {
  const send = (s: Scene, request: string, u: { id: string }, who: Who = 'inspector', result = 'ok') =>
    s.call(who, 'fn_submit_inspection_once', { p_request_id: request, p_equipment_id: u.id, p_result: result })
  const count = (s: Scene, u: { id: string }) =>
    s.one('select count(*) from inspections where equipment_id = $1', [u.id])

  it(
    'is the same inspection, as it was first answered',
    scene(async (s) => {
      const u = await unit(s)
      const request = randomUUID()
      const first = await send(s, request, u)
      expect(await send(s, request, u, 'inspector', 'not_ok')).toBe(first)
      expect(await count(s, u)).toBe(1)
      expect(await s.one('select overall_result from inspections where id = $1', [first])).toBe('pass')
      // the next round of the same unit has an id of its own
      expect(await send(s, randomUUID(), u)).not.toBe(first)
      expect(await count(s, u)).toBe(2)
    }),
  )

  it(
    'an id of one inspection is no way to another unit, nor to another person’s, nor may it be missing',
    scene(async (s) => {
      const [u, other] = [await unit(s), await unit(s)]
      const request = randomUUID()
      await send(s, request, u)
      expect(await s.refusal(send(s, request, other))).toMatch(/^INVALID_REQUEST/)
      expect(await s.refusal(send(s, request, u, 'equipmentKeeper'))).toMatch(/^INVALID_REQUEST/)
      expect(await s.refusal(send(s, null as never, u))).toMatch(/^INVALID_REQUEST/)
      expect([await count(s, u), await count(s, other)]).toEqual([1, 0])
    }),
  )

  it(
    'what was refused can be sent again with the same id',
    scene(async (s) => {
      const u = await unit(s)
      const request = randomUUID()
      expect(await s.refusal(send(s, request, u, 'inspector', 'maybe'))).toBe('INVALID_RESULT')
      await send(s, request, u)
      expect(await count(s, u)).toBe(1)
    }),
  )
})

describe('two people at the same moment', () => {
  /**
   * The first does something and has not finished; the second starts, and has to
   * wait for them; then the first finishes. Returns what the second was refused with.
   */
  async function atOnce(
    lay: (s: Scene) => Promise<Shelf & { ids: string[] }>,
    first: (s: Scene, m: Shelf & { ids: string[] }) => Promise<unknown>,
    second: (s: Scene, m: Shelf & { ids: string[] }) => Promise<unknown>,
  ) {
    const [a, b, eye]: pg.Client[] = await Promise.all([connect(), connect(), connect()])
    const [one, two] = [new Scene(a), new Scene(b)]
    try {
      // kept for good, since the second one has to see it: this test's own database goes away after it
      const made = await lay(one)
      await a.query('begin')
      await b.query('begin')
      const pid = (await b.query('select pg_backend_pid() as pid')).rows[0].pid
      await first(one, made)
      const answer = two.refusal(second(two, made))
      // until the database itself says that the second one waits
      for (const end = Date.now() + 5000; ; ) {
        const { rows } = await eye.query("select 1 from pg_stat_activity where pid = $1 and wait_event_type = 'Lock'", [pid])
        if (rows.length) break
        if (Date.now() > end) throw new Error('The second one did not wait for the first')
        await new Promise((r) => setTimeout(r, 10))
      }
      await a.query('commit')
      const refused = await answer
      await b.query('commit')
      return { refused, stock: await stock(new Scene(eye), made) }
    } finally {
      await Promise.all([a.end(), b.end(), eye.end()])
    }
  }
  /** Outside a transaction a savepoint is refused, so the laying out is one of its own. */
  const laid = (stockOf: number, ...steps: ((s: Scene, id: string) => Promise<unknown>)[]) => (ask: number[]) =>
    async (s: Scene) => {
      await s.sql('begin')
      const g = await shelf(s, stockOf)
      const ids: string[] = []
      for (const qty of ask) {
        const id = await raise(s, g, qty)
        for (const step of steps) await step(s, id)
        ids.push(id)
      }
      await s.sql('commit')
      return { ...g, ids }
    }

  it('the same request handed over by both goes out once', async () => {
    const { refused, stock } = await atOnce(
      laid(10, approve)([4]),
      (s, m) => handOver(s, m.ids[0]),
      (s, m) => handOver(s, m.ids[0]),
    )
    expect(refused).toBe('BAD_STATUS')
    expect(stock).toBe(6)
  })

  it('the last pieces approved for two requests are given to one', async () => {
    const { refused } = await atOnce(
      laid(10)([7, 7]),
      (s, m) => approve(s, m.ids[0]),
      (s, m) => approve(s, m.ids[1]),
    )
    expect(refused).toBe('INSUFFICIENT_STOCK')
  })

  it('two corrections that together go under zero: the second is refused', async () => {
    const { refused, stock } = await atOnce(
      laid(10)([]),
      (s, m) => adjust(s, m, -6),
      (s, m) => adjust(s, m, -6),
    )
    expect(refused).toBe('STOCK_NEGATIVE')
    expect(stock).toBe(4)
  })

  it('two permits get two numbers', async () => {
    const { refused } = await atOnce(
      laid(1)([]),
      (s) => s.as('observer', NEW_PERMIT),
      (s) => s.as('observer', NEW_PERMIT),
    )
    expect(refused).toBeNull()
  })
})
