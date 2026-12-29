import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

const Ctx = createContext<{ session: Session | null; loading: boolean }>({ session: null, loading: true })
export const useAuth = () => useContext(Ctx)

const IDLE_MS = 15 * 60 * 1000 // logout automático por inatividade

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return
    let t = setTimeout(() => supabase.auth.signOut({ scope: 'local' }), IDLE_MS)
    const reset = () => { clearTimeout(t); t = setTimeout(() => supabase.auth.signOut({ scope: 'local' }), IDLE_MS) }
    const evs = ['click', 'keydown', 'touchstart', 'mousemove'] as const
    evs.forEach(e => window.addEventListener(e, reset))
    return () => { clearTimeout(t); evs.forEach(e => window.removeEventListener(e, reset)) }
  }, [session])

  return <Ctx.Provider value={{ session, loading }}>{children}</Ctx.Provider>
}
