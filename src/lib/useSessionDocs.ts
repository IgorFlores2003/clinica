import { useQuery } from '@tanstack/react-query'
import type { SessionDoc } from './prontuario'
import { supabase } from './supabase'
import { useVault } from './vault'

export const sessionDocsKey = (patientId: string, kind: 'note' | 'prontuario') => ['sdocs', patientId, kind]

/** Notas ou prontuário (com os rascunhos) de um paciente, já descriptografados. */
export function useSessionDocs(patientId: string, kind: 'note' | 'prontuario') {
  const v = useVault()
  return useQuery({ queryKey: sessionDocsKey(patientId, kind), queryFn: async () => {
    const { data, error } = await supabase.from('session_docs').select('id, kind, session_date, content_enc, created_at, amends, event, session_number')
      .eq('patient_id', patientId).in('kind', kind === 'note' ? ['note'] : ['prontuario', 'rascunho']).order('session_date', { ascending: false }).order('created_at', { ascending: false })
    if (error) throw error
    return Promise.all(data.map(async ({ content_enc, ...doc }) => ({ ...doc, html: await v.decText(content_enc) }) as SessionDoc)) } })
}
