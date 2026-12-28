import { createClient } from '@supabase/supabase-js'

// Aceita a URL com lixo (barra final, /rest/v1…): usa só o domínio.
const origin = (u?: string) => { try { return u ? new URL(u.trim()).origin : undefined } catch { return undefined } }

export const supabase = createClient(
  origin(import.meta.env.VITE_SUPABASE_URL) ?? 'http://localhost',
  (import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'missing').trim(),
  // sessionStorage: a sessão morre ao fechar a aba (mais seguro que localStorage)
  { auth: { storage: window.sessionStorage, autoRefreshToken: true } },
)
export const configured = Boolean(origin(import.meta.env.VITE_SUPABASE_URL))
