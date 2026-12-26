import { spawn } from 'node:child_process'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join } from 'node:path'
import { build } from 'vite'
import { buildBase, connect, copyBase, serverUri } from '../db/build.ts'
import { layOut } from '../db/lay-out.ts'
import { Scene } from '../db/scene.ts'
import { postgrest } from './postgrest.ts'
import { ADDRESS, API_PORT, DATABASE, PORT, SECRET, token } from './settings.ts'

/**
 * The whole app on this machine: its real pages, PostgREST in front of a temporary
 * database with made-up rows, and nothing else. Of Supabase's own services only the
 * upload of a file is here, and it writes the row and not the picture.
 */
const root = join(import.meta.dirname, '../..')
const pages = join(root, 'node_modules/.cache/safety-test-app')

process.env.VITE_SUPABASE_URL = ADDRESS
process.env.VITE_SUPABASE_ANON_KEY = token({ role: 'anon' })
await Promise.all([
  build({ root, logLevel: 'warn', build: { outDir: pages, emptyOutDir: true } }),
  buildBase().then(() => copyBase('screens')),
])

const db = await connect(DATABASE)
await db.query(`
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'safety_test_door') then
      create role safety_test_door login noinherit password 'door';
    end if;
  end $$;
  grant anon, authenticated to safety_test_door;`)

// a row of everything, for the pages that show one
await db.query('begin')
const made = await layOut(new Scene(db))
await db.query('commit')

const api = spawn(await postgrest(), [], {
  stdio: ['ignore', 'ignore', 'inherit'],
  env: {
    PGRST_DB_URI: serverUri(DATABASE, 'safety_test_door', 'door'),
    PGRST_DB_SCHEMAS: 'public',
    PGRST_DB_ANON_ROLE: 'anon',
    PGRST_JWT_SECRET: SECRET,
    PGRST_SERVER_HOST: '127.0.0.1',
    PGRST_SERVER_PORT: String(API_PORT),
    PGRST_LOG_LEVEL: 'error',
  },
})
api.on('exit', (code) => {
  console.error(`PostgREST stopped: ${code}`)
  process.exit(1)
})
const stop = () => {
  api.removeAllListeners('exit')
  api.kill()
  process.exit()
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
}

function toApi(req: IncomingMessage, res: ServerResponse) {
  const onward = request(
    {
      host: '127.0.0.1',
      port: API_PORT,
      method: req.method,
      path: req.url!.replace('/rest/v1', ''),
      headers: req.headers,
    },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers)
      answer.pipe(res)
    },
  )
  onward.on('error', () => res.writeHead(502).end())
  req.pipe(onward)
}

/** Keeps the row of an uploaded file, as the person who sent it: the rule about it is in the database. */
async function upload(req: IncomingMessage, res: ServerResponse, bucket: string, name: string) {
  for await (const _ of req); // the picture itself is not kept
  const claims = Buffer.from(req.headers.authorization?.split('.')[1] ?? '', 'base64url').toString() || '{}'
  try {
    await db.query('begin')
    await db.query("select set_config('request.jwt.claims', $1, true)", [claims])
    await db.query('set local role authenticated')
    await db.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, name])
    await db.query('commit')
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ Key: `${bucket}/${name}`, Id: name }))
  } catch (e) {
    await db.query('rollback')
    res.writeHead(403, { 'content-type': 'application/json' }).end(JSON.stringify({ message: (e as Error).message }))
  }
}

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url!, ADDRESS).pathname)
  if (path.startsWith('/rest/v1/')) return toApi(req, res)
  if (path === '/laid-out.json') return void res.end(JSON.stringify(made))
  const file = /^\/storage\/v1\/object\/([\w-]+)\/(.+)$/.exec(path)
  if (file && req.method === 'POST') return void upload(req, res, file[1], file[2])
  if (/^\/(auth|storage|functions|realtime)\/v1\//.test(path)) return void res.writeHead(404).end()

  let page = join(pages, path)
  if (!page.startsWith(pages) || !existsSync(page) || statSync(page).isDirectory()) page = join(pages, 'index.html')
  res.writeHead(200, { 'content-type': TYPES[extname(page)] ?? 'application/octet-stream' })
  createReadStream(page).pipe(res)
}).listen(PORT, '127.0.0.1')
