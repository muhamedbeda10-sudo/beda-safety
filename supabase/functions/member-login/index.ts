// Per-person sign-in on a shared account.
//
// A shared login (e.g. hse2@) is used by several inspectors, and each of them
// has their own password. The browser cannot check those passwords — the
// hashes are unreadable to every client — so it asks here. This function runs
// with the service-role key, resolves "which person owns this password?", and
// if one matches it mints a one-time token the browser exchanges for a normal
// session on the shared account.
//
// It is deliberately callable without a user session (the caller is signing
// in), so it authenticates nothing but the person's password and answers with
// the same generic error for every failure.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

// Best-effort throttle so this cannot be used to grind through passwords.
// Per instance only — the bcrypt check is the real cost barrier.
const ATTEMPTS = new Map<string, { n: number; until: number }>()
const WINDOW_MS = 60_000
const MAX_ATTEMPTS = 10

function tooManyAttempts(key: string): boolean {
  const now = Date.now()
  const rec = ATTEMPTS.get(key)
  if (!rec || rec.until < now) {
    ATTEMPTS.set(key, { n: 1, until: now + WINDOW_MS })
    return false
  }
  rec.n += 1
  return rec.n > MAX_ATTEMPTS
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  if (!email || !password) return json({ error: 'invalid_credentials' }, 401)

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  if (tooManyAttempts(`${ip}|${email}`)) return json({ error: 'too_many_attempts' }, 429)

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data: matches, error: rpcErr } = await admin.rpc('fn_resolve_member_login', {
    p_email: email,
    p_password: password,
  })
  if (rpcErr) return json({ error: 'server_error' }, 500)

  const match = Array.isArray(matches) ? matches[0] : matches
  if (!match?.member_name) return json({ error: 'invalid_credentials' }, 401)

  // Mint a one-time token for the shared account; the browser trades it for a
  // session. No email is sent — generateLink only creates the token.
  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  })
  const tokenHash = link?.properties?.hashed_token
  if (linkErr || !tokenHash) return json({ error: 'server_error' }, 500)

  return json({ name: match.member_name, token_hash: tokenHash })
})
