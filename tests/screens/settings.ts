import { createHmac } from 'node:crypto'
import { PEOPLE, type Who } from '../db/people.ts'

/** Shared by the server of the screen tests and the tests themselves. This machine only. */
export const PORT = 4599
export const API_PORT = 4598
export const ADDRESS = `http://127.0.0.1:${PORT}`
export const DATABASE = 'safety_test_screens'
/** Signs the sign-ins of the made-up people, on the temporary server alone. */
export const SECRET = 'only-for-the-tests-on-this-machine-0123456789'

const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
export function token(claims: object): string {
  const body = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ exp: Math.floor(Date.now() / 1000) + 86_400, ...claims })}`
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`
}

/** What the browser keeps once somebody has signed in. */
export function session(who: Who) {
  const { id, email } = PEOPLE[who]
  return {
    access_token: token({ sub: id, role: 'authenticated', aud: 'authenticated' }),
    refresh_token: 'none',
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: Math.floor(Date.now() / 1000) + 86_400,
    user: { id, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  }
}
