import { supabase } from './supabase'
/** Registra eventos que o banco não vê sozinho (login, exportações, impressão). Falha silenciosa. */
export async function audit(action: string, detail?: string) {
  const { data } = await supabase.auth.getUser()
  if (data.user) await supabase.from('audit_log').insert({ owner_id: data.user.id, action, detail: detail ?? null })
}
