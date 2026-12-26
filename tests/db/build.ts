import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { PEOPLE, SHARED_NAMES } from './people.ts'

/**
 * The temporary database of the tests: built from nothing out of the files in
 * supabase/migrations/, with made-up people, and thrown away.
 *
 * It is always this machine's own. There is no setting for an address, so no
 * test can reach the factory's database, whatever stands in the environment.
 */
const SERVER = {
  host: '127.0.0.1',
  port: Number(process.env.TEST_DB_PORT ?? 55432),
  user: 'postgres',
  password: process.env.TEST_DB_PASSWORD ?? 'postgres',
}
export const PREFIX = 'safety_test_'
export const BASE = PREFIX + 'base'

// a date stays the text it is: the driver would make a local midnight of it
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v)
// sums and counts, none of them near the limit of a number here
pg.types.setTypeParser(pg.types.builtins.INT8, Number)

export async function connect(database: string): Promise<pg.Client> {
  if (database !== 'postgres' && !database.startsWith(PREFIX)) {
    throw new Error(`Not a test database: ${database}`)
  }
  const client = new pg.Client({ ...SERVER, database })
  await client.connect()
  return client
}

export const serverUri = (database: string, user: string, password: string) =>
  `postgres://${user}:${password}@${SERVER.host}:${SERVER.port}/${database}`

const root = join(import.meta.dirname, '../..')
const migrations = join(root, 'supabase/migrations')

/** Rows of real people and stock, not rules. The tests bring their own. */
const ROWS_ONLY = [
  '20260822_seed_hse2_members.sql',
  '20260907_ppe_history_import.sql',
  '20260907_store_seed.sql',
]

/** Files of one day that were run in another order than their names say. */
const ORDER_IN_A_DAY = [
  '20260908_ppe_types_and_prices.sql',
  '20260908_ppe_issue_requests.sql',
  '20260908_ppe_request_lifecycle.sql',
  '20261003_ppe_requests_for_departments.sql',
  '20261003_app_updates.sql',
  '20261003_risk_assessments.sql',
  '20261003_risk_assessment_template.sql',
  '20261004_risk_main_points.sql',
  '20261004_permissions.sql',
]

/** Every migration in the order it was run. A new file is taken by itself. */
export function migrationFiles(): string[] {
  const day = (f: string) => f.slice(0, 8)
  return readdirSync(migrations)
    .filter((f) => f.endsWith('.sql') && !ROWS_ONLY.includes(f))
    .sort((a, b) => {
      if (day(a) !== day(b)) return day(a) < day(b) ? -1 : 1
      const [x, y] = [ORDER_IN_A_DAY.indexOf(a), ORDER_IN_A_DAY.indexOf(b)]
      return x !== y ? x - y : a < b ? -1 : 1
    })
}

/** Builds the database every test file takes its own copy of. */
export async function buildBase() {
  const server = await connect('postgres')
  await server.query(`drop database if exists ${BASE} with (force)`)
  await server.query(`create database ${BASE}`)
  await server.end()

  const db = await connect(BASE)
  const run = async (folder: string, file: string) => {
    try {
      await db.query('begin')
      await db.query(readFileSync(join(folder, file), 'utf8'))
      await db.query('commit')
    } catch (e) {
      throw new Error(`${file} does not run on the test database: ${(e as Error).message}`)
    }
  }
  const own = join(import.meta.dirname, 'sql')
  try {
    await run(own, 'platform.sql')
    await run(own, 'clock.sql')
    await run(own, 'base.sql')
    for (const file of migrationFiles()) {
      await run(migrations, file)
      if (file === '20260805_schedule_anchors_and_holidays.sql') await run(own, 'holidays.sql')
    }
    await addPeople(db)
  } finally {
    await db.end()
  }
}

async function addPeople(db: pg.Client) {
  for (const p of Object.values(PEOPLE)) {
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [
      p.id,
      p.email,
      { name: p.name },
    ])
    await db.query('update public.profiles set role = $2, is_active = $3 where id = $1', [
      p.id,
      p.role,
      p.active,
    ])
    for (const permission of p.permissions) {
      await db.query('insert into public.profile_permissions (profile_id, permission) values ($1, $2)', [
        p.id,
        permission,
      ])
    }
  }
  for (const name of SHARED_NAMES) {
    await db.query('insert into public.profile_members (profile_id, name) values ($1, $2)', [
      PEOPLE.shared.id,
      name,
    ])
  }
}

/** A copy of its own for one test file. */
export async function copyBase(name: string): Promise<string> {
  const database = PREFIX + name
  const server = await connect('postgres')
  await server.query(`drop database if exists ${database} with (force)`)
  await server.query(`create database ${database} template ${BASE}`)
  await server.end()
  return database
}

export async function drop(database: string) {
  if (!database.startsWith(PREFIX)) throw new Error(`Not a test database: ${database}`)
  const server = await connect('postgres')
  await server.query(`drop database if exists ${database} with (force)`)
  await server.end()
}
