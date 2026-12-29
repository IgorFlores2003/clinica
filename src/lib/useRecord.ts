import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { useVault } from './vault'

/** Documento único por paciente e tipo, criptografado no navegador. */
export function useRecord(patientId: string, kind: 'anamnese' | 'formulacao') {
  const v = useVault(); const qc = useQueryClient(); const queryKey = ['record', patientId, kind]
  const { data, isLoading, error } = useQuery({ queryKey, queryFn: async () => {
    const { data, error } = await supabase.from('patient_records').select('content_enc').eq('patient_id', patientId).eq('kind', kind).maybeSingle(); if (error) throw error
    return data ? await v.decText(data.content_enc) : '' } })
  async function save(content: string) {
    await qc.cancelQueries({ queryKey })
    qc.setQueryData(queryKey, content)
    const { error } = await supabase.from('patient_records').upsert(
      { patient_id: patientId, kind, content_enc: await v.encText(content), updated_at: new Date().toISOString() }, { onConflict: 'patient_id,kind' })
    if (error) throw error
  }
  return { content: data, isLoading, failed: !!error && data === undefined, save }
}
