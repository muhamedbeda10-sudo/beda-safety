import { supabase } from './supabase'

/**
 * Per-person sign-in on a shared account.
 *
 * The HSE logins are shared by several inspectors, and each of them has their
 * own password. Those passwords are not the account's Supabase password and
 * their hashes are unreadable to the browser, so the check happens inside the
 * `member-login` Edge Function. It answers with the person's name plus a
 * one-time token that we trade for an ordinary session on the shared account.
 */
export interface MemberLogin {
  name: string
  token_hash: string
}

export type MemberLoginResult =
  | { kind: 'ok'; login: MemberLogin }
  | { kind: 'no_match' }
  | { kind: 'throttled' }

export async function resolveMemberLogin(
  email: string,
  password: string,
): Promise<MemberLoginResult> {
  const { data, error } = await supabase.functions.invoke<MemberLogin>('member-login', {
    body: { email, password },
  })

  if (!error) {
    return data?.name && data?.token_hash ? { kind: 'ok', login: data } : { kind: 'no_match' }
  }

  // supabase-js wraps non-2xx responses; a 429 is worth telling the user about,
  // everything else is just "these credentials don't match".
  const ctx = (error as { context?: Response }).context
  if (ctx?.status === 429) return { kind: 'throttled' }
  return { kind: 'no_match' }
}
