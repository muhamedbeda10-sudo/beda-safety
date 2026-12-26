import { randomUUID } from 'node:crypto'
import type pg from 'pg'
import { PEOPLE, type Who } from './people.ts'

type Row = Record<string, any>

/**
 * One test's stand on the database. All it does is taken back at its end, so no
 * test sees what another one did.
 */
export class Scene {
  private db: pg.Client
  constructor(db: pg.Client) {
    this.db = db
  }

  /** As the database's own hand: to lay out what a test starts with and to look at what came of it. */
  async sql(text: string, params: unknown[] = []): Promise<Row[]> {
    return (await this.db.query(text, params)).rows
  }

  /** The only row, or its only value. */
  async one(text: string, params: unknown[] = []) {
    const rows = await this.sql(text, params)
    if (rows.length !== 1) throw new Error(`Expected one row, got ${rows.length}: ${text}`)
    const values = Object.values(rows[0])
    return values.length === 1 ? values[0] : rows[0]
  }

  /** Sets the clock of this test. */
  async at(when: string) {
    await this.db.query("select set_config('test.now', $1, true)", [when])
  }

  /**
   * As a person signed in to the app, the way the app's own calls arrive. What is
   * refused is thrown, and leaves nothing behind.
   */
  async as(who: Who | { id: string } | null, text: string, params: unknown[] = []) {
    const id = typeof who === 'string' ? PEOPLE[who].id : who?.id
    const role = id ? 'authenticated' : 'anon'
    await this.db.query('savepoint person')
    try {
      await this.db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify(id ? { sub: id, role } : { role }),
      ])
      await this.db.query(`set local role ${role}`)
      const result = await this.db.query(text, params)
      await this.db.query('reset role')
      await this.db.query("select set_config('request.jwt.claims', '', true)")
      await this.db.query('release savepoint person')
      return { rows: result.rows as Row[], count: result.rowCount ?? 0 }
    } catch (e) {
      await this.db.query('rollback to savepoint person')
      throw e
    }
  }

  /** Runs a piece of a test and takes back what it did when it throws. */
  async undone(piece: () => Promise<void>) {
    await this.db.query('savepoint piece')
    try {
      await piece()
      await this.db.query('release savepoint piece')
    } catch (e) {
      await this.db.query('rollback to savepoint piece')
      throw e
    }
  }

  /** Calls a function of the database as a person, with its arguments by name. */
  async call(who: Who | { id: string } | null, fn: string, args: Row = {}) {
    const names = Object.keys(args)
    const { rows } = await this.as(
      who,
      `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as value`,
      names.map((n) => (args[n] !== null && typeof args[n] === 'object' ? JSON.stringify(args[n]) : args[n])),
    )
    return rows[0]?.value
  }

  /** What a call was refused with, by the word before the colon; null when it went through. */
  async refusal(attempt: Promise<unknown>): Promise<string | null> {
    try {
      await attempt
      return null
    } catch (e) {
      const message = (e as Error).message
      return /^[A-Z_]+(?=:)/.exec(message)?.[0] ?? message
    }
  }
}

export interface UnitItem {
  kind?: 'check' | 'number' | 'date' | 'text'
  min?: number
  max?: number
  active?: boolean
}

/** A made-up unit with its items, in the order given. */
export async function unit(s: Scene, more: Row = {}, items: UnitItem[] = []) {
  const type = await s.one(
    "insert into equipment_types (name, default_frequency) values ('Test type', 'monthly') returning id",
  )
  const code = randomUUID()
  const row: Row = {
    equipment_type_id: type,
    qr_code: `QR-${code}`,
    tag_number: `T-${code}`,
    name: 'Test unit',
    location: 'F1',
    frequency: 'daily',
    next_due_date: '2026-12-01',
    category: 'extinguisher',
    inspection_mode: items.length ? 'checklist' : 'simple',
    ...more,
  }
  const cols = Object.keys(row)
  const id = (await s.one(
    `insert into equipment (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
    Object.values(row),
  )) as string
  const itemIds: string[] = []
  for (const [i, it] of items.entries()) {
    itemIds.push(
      (await s.one(
        `insert into equipment_checklist_items (equipment_id, item_text, sort_order, kind, min_value, max_value, is_active)
         values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [id, `Item ${i + 1}`, i + 1, it.kind ?? 'check', it.min ?? null, it.max ?? null, it.active ?? true],
      )) as string,
    )
  }
  return { id, items: itemIds }
}

/** A made-up thing on the shelf, with `stock` pieces of it, and somebody to give it to. */
export async function shelf(s: Scene, stock: number, returnable = true) {
  const item = await s.one(
    "insert into ppe_items (name, is_returnable) values ('Test helmet', $1) returning id",
    [returnable],
  )
  const variant = (await s.one(
    'insert into ppe_variants (ppe_item_id, size_label, sku, unit_price) values ($1, $2, $3, 25) returning id',
    [item, 'L', randomUUID()],
  )) as string
  if (stock) {
    await s.sql(
      "insert into stock_movements (ppe_variant_id, movement_type, qty, done_by) values ($1, 'in', $2, $3)",
      [variant, stock, PEOPLE.owner.id],
    )
  }
  const employee = (await s.one(
    "insert into employees (emp_code, name, department) values ($1, 'Test worker', 'Test department') returning id",
    [randomUUID()],
  )) as string
  return { item: item as string, variant, employee }
}
