import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * PostgREST, the program that stands between the app and the database in Supabase
 * too. Fetched once, held to one version and to its fingerprint.
 */
const VERSION = 'v14.5'
const SHA256 = 'ab5cc7e974d4940447991804588cfb8b3f7b2c57b691f0905df04d51ede69470'
const URL = `https://github.com/PostgREST/postgrest/releases/download/${VERSION}/postgrest-${VERSION}-linux-static-x86-64.tar.xz`

export async function postgrest(): Promise<string> {
  const given = process.env.POSTGREST_BIN
  if (given) return given
  if (process.platform !== 'linux' || process.arch !== 'x64') {
    throw new Error('Install PostgREST and give its path in POSTGREST_BIN: only Linux x64 is fetched by itself')
  }
  const folder = join(import.meta.dirname, '../../node_modules/.cache/postgrest', VERSION)
  const program = join(folder, 'postgrest')
  if (existsSync(program)) return program

  const answer = await fetch(URL)
  if (!answer.ok) throw new Error(`PostgREST could not be fetched: ${answer.status}`)
  const packed = Buffer.from(await answer.arrayBuffer())
  const found = createHash('sha256').update(packed).digest('hex')
  if (found !== SHA256) throw new Error(`PostgREST is not the file it was: ${found}`)
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'p.tar.xz'), packed)
  execFileSync('tar', ['-xJf', 'p.tar.xz'], { cwd: folder })
  return program
}
