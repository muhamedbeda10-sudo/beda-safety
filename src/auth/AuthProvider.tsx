import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Permission, Profile, Role } from '../lib/domain'
import { resolveMemberLogin } from '../lib/memberLogin'
import { t } from '../i18n/ar'

/** The person behind a shared login, established by their own password at
 *  sign-in. A shared account has no other way in, so this is never a guess. */
interface Member {
  name: string
}

const MEMBER_KEY = 'linkmisr.member'

function readMember(userId: string): Member | null {
  try {
    const raw = localStorage.getItem(`${MEMBER_KEY}.${userId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Member>
    return parsed?.name ? { name: parsed.name } : null
  } catch {
    return null
  }
}

function writeMember(userId: string, member: Member | null) {
  try {
    if (member) localStorage.setItem(`${MEMBER_KEY}.${userId}`, JSON.stringify(member))
    else localStorage.removeItem(`${MEMBER_KEY}.${userId}`)
  } catch {
    /* private mode — the app still works, it just asks again next time */
  }
}

interface AuthState {
  loading: boolean
  session: Session | null
  profile: Profile | null
  role: Role | null
  /** Name of the person using a shared login; null on a personal account. */
  memberName: string | null
  /**
   * What this person may do. The database asks the same question of every
   * write, so this only decides what is worth showing them.
   */
  can: (permission: Permission) => boolean
  isAdmin: boolean
  isOwner: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [permissions, setPermissions] = useState<string[]>([])
  const [member, setMember] = useState<Member | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadProfile(s: Session | null) {
      if (!s) {
        if (!cancelled) {
          setProfile(null)
          setPermissions([])
          setMember(null)
          setLoading(false)
        }
        return
      }
      const [{ data }, { data: grants }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle(),
        supabase.from('profile_permissions').select('permission').eq('profile_id', s.user.id),
      ])
      if (!cancelled) {
        setProfile(data ?? null)
        setPermissions((grants ?? []).map((g) => g.permission))
        setMember(readMember(s.user.id))
        setLoading(false)
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return
      setSession(data.session)
      void loadProfile(data.session)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      void loadProfile(s)
    })

    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const address = email.trim()
    let userId: string
    let signedInMember: Member | null = null

    // A personal password on a shared login is checked first, so those sign-ins
    // never spend a failed attempt against Supabase's auth rate limit. Anything
    // this cannot resolve — including the service being unreachable — falls
    // through to the ordinary account password below.
    const resolved = await resolveMemberLogin(address, password)
    if (resolved.kind === 'throttled') return t.login.tooManyAttempts

    if (resolved.kind === 'ok') {
      const { data: otp, error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: resolved.login.token_hash,
        type: 'magiclink',
      })
      if (otpErr || !otp.user) return t.login.failed
      userId = otp.user.id
      signedInMember = { name: resolved.login.name }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: address,
        password,
      })
      if (error) return t.login.failed
      userId = data.user.id
    }

    const { data: p } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (!p || !p.is_active) {
      await supabase.auth.signOut()
      return t.login.inactive
    }

    // An account with people listed on it is shared, and the account password
    // says nothing about who is holding the phone. Only a personal password
    // gets in, so every inspection carries a real name.
    if (!signedInMember) {
      const { count } = await supabase
        .from('profile_members')
        .select('id', { count: 'exact', head: true })
        .eq('profile_id', userId)
        .eq('is_active', true)
      if ((count ?? 0) > 0) {
        await supabase.auth.signOut()
        return t.login.personalPasswordRequired
      }
    }

    writeMember(userId, signedInMember)
    setMember(signedInMember)
    return null
  }, [])

  const signOut = useCallback(async () => {
    const uid = session?.user.id
    if (uid) writeMember(uid, null)
    setMember(null)
    await supabase.auth.signOut()
  }, [session?.user.id])

  const value = useMemo<AuthState>(() => {
    const active = profile?.is_active ? profile : null
    const role = (active?.role as Role | undefined) ?? null
    const isOwner = role === 'owner'
    const isAdmin = role === 'owner' || role === 'admin'
    const granted = new Set(permissions)
    return {
      loading,
      session,
      profile: active,
      role,
      memberName: member?.name ?? null,
      // An administrator is never short of a permission, so a new one needs no
      // backfill for them — exactly as the database decides it.
      can: (permission) => isAdmin || granted.has(permission),
      isAdmin,
      isOwner,
      signIn,
      signOut,
    }
  }, [loading, session, profile, permissions, member, signIn, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
