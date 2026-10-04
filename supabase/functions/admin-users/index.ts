// Admin-only user management.
//
// Runs with the service-role key so it can create auth accounts and set
// passwords — work that must never happen in the browser. Every request is
// re-authorized here: the caller must present a valid JWT AND be an active
// administrator in `public.profiles`. The UI guards are cosmetic; this is the
// gate.
//
// Administrators are the owner's to make and unmake. This key could rewrite
// anything, so the rule has to hold here too: an administrator may create,
// re-password and delete ordinary people only, and nothing an administrator
// sends can reach another administrator or the owner.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const ROLES = ['admin', 'user']

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500)

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // --- authenticate the caller from their JWT ---
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'unauthorized' }, 401)
  const { data: caller, error: callerErr } = await admin.auth.getUser(token)
  if (callerErr || !caller?.user) return json({ error: 'unauthorized' }, 401)

  // --- authorize: caller must be an active administrator ---
  const { data: me } = await admin
    .from('profiles')
    .select('role, is_active')
    .eq('id', caller.user.id)
    .maybeSingle()
  if (!me || !me.is_active || (me.role !== 'admin' && me.role !== 'owner')) {
    return json({ error: 'forbidden' }, 403)
  }
  const isOwner = me.role === 'owner'

  /** Only the owner may reach a profile that is not an ordinary user. */
  async function mayTouch(userId: string): Promise<boolean> {
    if (isOwner) return true
    const { data: target } = await admin
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle()
    return (target?.role ?? 'user') === 'user'
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }
  const action = String(body.action ?? '')

  if (action === 'create_user') {
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    const name = String(body.name ?? '').trim()
    const role = String(body.role ?? 'user')

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'invalid_email' }, 400)
    if (password.length < 6) return json({ error: 'weak_password' }, 400)
    if (!ROLES.includes(role)) return json({ error: 'invalid_role' }, 400)
    if (role !== 'user' && !isOwner) return json({ error: 'forbidden' }, 403)

    const display = name || email.split('@')[0]
    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: display },
    })
    if (cErr || !created?.user) return json({ error: cErr?.message ?? 'create_failed' }, 400)

    // the on-signup trigger inserts the profile with no permissions at all;
    // apply the requested role + name explicitly.
    const { error: pErr } = await admin
      .from('profiles')
      .update({ role, name: display, is_active: true })
      .eq('id', created.user.id)
    if (pErr) return json({ error: pErr.message }, 400)

    return json({ ok: true, id: created.user.id })
  }

  if (action === 'set_password') {
    const userId = String(body.user_id ?? '')
    const password = String(body.password ?? '')
    if (!userId) return json({ error: 'invalid_input' }, 400)
    if (password.length < 6) return json({ error: 'weak_password' }, 400)
    if (!(await mayTouch(userId))) return json({ error: 'forbidden' }, 403)

    const { error: uErr } = await admin.auth.admin.updateUserById(userId, { password })
    if (uErr) return json({ error: uErr.message }, 400)
    return json({ ok: true })
  }

  if (action === 'delete_user') {
    const userId = String(body.user_id ?? '')
    if (!userId) return json({ error: 'invalid_input' }, 400)
    if (userId === caller.user.id) return json({ error: 'cannot_delete_self' }, 400)
    if (!(await mayTouch(userId))) return json({ error: 'forbidden' }, 403)

    // Anything this account signed stays signed. Deleting the account would
    // take the inspection log, the PPE issues and the stock movements with it,
    // so an account with history can only be deactivated, never removed.
    const counted = await Promise.all(
      [
        ['inspections', 'inspector_id'],
        ['ppe_issues', 'issued_by'],
        ['stock_movements', 'done_by'],
      ].map(([table, column]) =>
        admin.from(table).select('id', { count: 'exact', head: true }).eq(column, userId),
      ),
    )
    const history = counted.reduce((sum, r) => sum + (r.count ?? 0), 0)
    if (history > 0) return json({ error: 'has_history', count: history }, 409)

    const { error: dErr } = await admin.auth.admin.deleteUser(userId)
    if (dErr) return json({ error: dErr.message }, 400)
    return json({ ok: true })
  }

  return json({ error: 'unknown_action' }, 400)
})
