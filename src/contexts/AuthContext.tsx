import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { User } from '@/types'

interface AuthContextValue {
  session: Session | null
  user: User | null
  loading: boolean
  profileError: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  verifyPin: (pin: string) => Promise<boolean>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [profileError, setProfileError] = useState(false)

  async function loadProfile(session: Session | null) {
    if (!session) { setUser(null); return }

    // PIN exclu volontairement : la vérification se fait côté serveur via verifyPin()
    const { data, error } = await supabase
      .from('users')
      .select('id, email, name, initials, role, agence_id, archived, ghost_worker, is_demo, current_worksite_id')
      .eq('email', session.user.email)
      .single()

    if (error || !data) {
      setUser(null)
      setProfileError(true)
      return
    }

    setProfileError(false)
    setUser(data as User)
  }

  useEffect(() => {
    const timeout = setTimeout(() => setLoading(false), 5000)

    supabase.auth.getSession().then(({ data: { session } }) => {
      clearTimeout(timeout)
      setSession(session)
      loadProfile(session).finally(() => setLoading(false))
    }).catch(() => {
      clearTimeout(timeout)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      loadProfile(session)
    })

    return () => { clearTimeout(timeout); subscription.unsubscribe() }
  }, [])

  async function signIn(email: string, password: string): Promise<string | null> {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return error.message
    return null
  }

  async function signOut() {
    await supabase.auth.signOut()
    setUser(null)
    setSession(null)
  }

  // Vérification PIN côté serveur — le PIN ne transite jamais dans le navigateur
  async function verifyPin(pin: string): Promise<boolean> {
    if (!user) return false
    const { data, error } = await supabase.rpc('verify_pin', { p_user_id: user.id, p_pin: pin })
    if (error) return false
    return data === true
  }

  return (
    <AuthContext.Provider value={{ session, user, loading, profileError, signIn, signOut, verifyPin }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider')
  return ctx
}
