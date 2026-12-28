import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL ?? 'http://localhost',
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'missing',
  // sessionStorage: a sessão morre ao fechar a aba (mais seguro que localStorage)
  { auth: { storage: window.sessionStorage, autoRefreshToken: true } },
)
export const configured = Boolean(import.meta.env.VITE_SUPABASE_URL)
