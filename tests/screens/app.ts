import { randomUUID } from 'node:crypto'
import { test as base, expect, type Page } from '@playwright/test'
import { connect } from '../db/build.ts'
import { PEOPLE, type Who } from '../db/people.ts'
import { Scene } from '../db/scene.ts'
import { ADDRESS, DATABASE, session } from './settings.ts'

export const PHONE = { width: 390, height: 844 }
export const DESK = { width: 1280, height: 800 }

/** Opens the app as somebody who has signed in. */
export async function signIn(page: Page, who: Who, name?: string) {
  await page.addInitScript(
    ([key, value, id, name]) => {
      localStorage.setItem(key, value)
      // the window with the latest news stays shut
      localStorage.setItem(`linkmisr.whatsnew.${id}`, '2099-01-01T00:00:00Z')
      // on a shared login, whose password it was
      if (name) localStorage.setItem(`linkmisr.member.${id}`, JSON.stringify({ name }))
    },
    ['sb-127-auth-token', JSON.stringify(session(who)), PEOPLE[who].id, name ?? ''],
  )
}

/** Opens the form of a unit as the scanner does. */
export async function openAsScanned(page: Page, unit: string) {
  await page.goto('/')
  await expect(page.locator('main')).toBeVisible()
  await page.evaluate(
    ([path, key]) => {
      history.pushState({ usr: { viaScan: true }, key, idx: 1 }, '', path)
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
    },
    [`/inspect/${unit}`, randomUUID().slice(0, 8)],
  )
}

export const test = base.extend<{ rows: <T>(work: (s: Scene) => Promise<T>) => Promise<T>; onlyHere: void }>({
  /** Rows straight in the test database: to make what a test starts with, and to see what came of it. */
  rows: async ({}, use) => {
    const db = await connect(DATABASE)
    await use(async (work) => {
      await db.query('begin')
      const made = await work(new Scene(db))
      await db.query('commit')
      return made
    })
    await db.end()
  },
  /** No page of a test reaches anything but this machine. */
  onlyHere: [
    async ({ context }, use) => {
      await context.route(
        (url) => /^https?:$/.test(url.protocol) && url.origin !== ADDRESS,
        (route) => route.abort(),
      )
      await use()
    },
    { auto: true },
  ],
})
export { expect }
