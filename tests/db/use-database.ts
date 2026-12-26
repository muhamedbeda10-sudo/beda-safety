import { randomUUID } from 'node:crypto'
import type pg from 'pg'
import { afterAll, beforeAll } from 'vitest'
import { connect, copyBase, drop } from './build.ts'
import { Scene } from './scene.ts'

/** A database for this test file, and `scene`, which gives each test its stand on it. */
export function useDatabase() {
  let database = ''
  let db: pg.Client
  beforeAll(async () => {
    database = await copyBase(randomUUID().slice(0, 8))
    db = await connect(database)
  })
  afterAll(async () => {
    await db?.end()
    if (database) await drop(database)
  })

  return {
    scene: (test: (s: Scene) => Promise<void>) => async () => {
      await db.query('begin')
      try {
        await test(new Scene(db))
      } finally {
        await db.query('rollback')
      }
    },
    /** A further connection, for two people at once. Closed by the caller. */
    connect: () => connect(database),
  }
}
