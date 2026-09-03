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
import type { Profile, Role } from '../lib/domain'
import { resolveMemberLogin } from '../lib/memberLogin'
import { t } from '../i18n/ar'

/** The person behind a shared login. `locked` means they proved it with their
 *  own password at sign-in, so the app must not let them claim another name. */
interface Member {
  name: string
  locked: boolean
}

const MEMBER_KEY = 'linkmisr.member'

function readMember(userId: string): Member | null {
  try {
    const raw = localStorage.getItem(`${MEMBER_KEY}.${userId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Member>
    return parsed?.name ? { name: parsed.name, locked: parsed.locked === true } : null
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
  /** Name of the person using a shared login, if known. */
  memberName: string | null
  /** True when that name came from their own password and cannot be changed. */
  memberLocked: boolean
  /** Remembers the person picked from the list on a shared login. */
  setMemberName: (name: string) => void
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [member, setMember] = useState<Member | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadProfile(s: Session | null) {
      if (!s) {
        if (!cancelled) {
          setProfile(null)
          setMember(null)
          setLoading(false)
        }
        return
      }
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', s.user.id)
        .maybeSingle()
      if (!cancelled) {
        setProfile(data ?? null)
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
      signedInMember = { name: resolved.login.name, locked: true }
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

    // Signing in with the account password clears any person this device had
    // remembered, so the next inspection asks again instead of guessing.
    writeMember(userId, signedInMember)
    setMember(signedInMember)
    return null
  }, [])

  const setMemberName = useCallback(
    (name: string) => {
      const uid = session?.user.id
      if (!uid) return
      const next: Member = { name, locked: false }
      writeMember(uid, next)
      setMember(next)
    },
    [session?.user.id],
  )

  const signOut = useCallback(async () => {
    const uid = session?.user.id
    if (uid) writeMember(uid, null)
    setMember(null)
    await supabase.auth.signOut()
  }, [session?.user.id])

  const value = useMemo<AuthState>(() => {
    const active = profile?.is_active ? profile : null
    return {
      loading,
      session,
      profile: active,
      role: (active?.role as Role | undefined) ?? null,
      memberName: member?.name ?? null,
      memberLocked: member?.locked === true,
      setMemberName,
      signIn,
      signOut,
    }
  }, [loading, session, profile, member, setMemberName, signIn, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
