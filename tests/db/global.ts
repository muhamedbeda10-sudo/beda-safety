import { buildBase } from './build.ts'

/** Once, before the first test. */
export default async function setup() {
  try {
    await buildBase()
  } catch (e) {
    if ((e as { code?: string }).code === 'ECONNREFUSED') {
      throw new Error('No test database on this machine. Start one: npm run test:db')
    }
    throw e
  }
}
