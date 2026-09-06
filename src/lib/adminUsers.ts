import { supabase } from './supabase'
import { t } from '../i18n/ar'

/**
 * Admin-only user management. The privileged work (creating auth accounts,
 * setting passwords) runs inside the `admin-users` Edge Function with the
 * service-role key — never in the browser. The function re-checks that the
 * caller is an active admin before doing anything.
 */
export type AdminAction =
  | { action: 'create_user'; email: string; name: string; password: string; role: string }
  | { action: 'set_password'; user_id: string; password: string }
  | { action: 'delete_user'; user_id: string }

function mapError(code: string): string {
  switch (code) {
    case 'forbidden':
    case 'unauthorized':
      return t.errors.forbidden
    case 'invalid_email':
      return t.errors.invalidEmail
    case 'weak_password':
      return t.errors.weakPassword
    case 'has_history':
      return t.users.deleteBlocked
    case 'cannot_delete_self':
      return t.users.deleteSelf
    default:
      if (/already.*regist|already exists|duplicate|exists/i.test(code)) return t.errors.emailExists
      if (!code) return t.errors.generic
      return code
  }
}

export async function callAdminUsers(payload: AdminAction): Promise<void> {
  const { error } = await supabase.functions.invoke('admin-users', { body: payload })
  if (!error) return

  // supabase-js wraps non-2xx responses in FunctionsHttpError with the
  // original Response available on `.context` — read our JSON error code.
  let code = ''
  const ctx = (error as { context?: Response }).context
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = (await ctx.json()) as { error?: string }
      code = String(body?.error ?? '')
    } catch {
      /* fall through to network error */
    }
  }
  throw new Error(code ? mapError(code) : t.errors.network)
}
