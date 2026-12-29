import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useVault } from '../lib/vault'
import DocEditor from './DocEditor'

/** Documento único por paciente (anamnese, formulação, contrato), criptografado. */
export default function RecordDoc({ patientId, kind }: { patientId: string; kind: 'anamnese' | 'formulacao' | 'contrato' }) {
  const v = useVault(); const qc = useQueryClient()
  const { data, isLoading, error } = useQuery({ queryKey: ['record', patientId, kind], queryFn: async () => {
    const { data, error } = await supabase.from('patient_records').select('content_enc').eq('patient_id', patientId).eq('kind', kind).maybeSingle(); if (error) throw error
    return data ? await v.decText(data.content_enc) : '' } })
  if (isLoading) return <p>Carregando…</p>
  if (error && data === undefined) return <p className="card err">Não foi possível abrir este documento. O conteúdo salvo não foi alterado; recarregue a página para tentar de novo.</p>
  return <div className="card"><DocEditor initial={data ?? ''} onSave={async html => {
    const { error } = await supabase.from('patient_records').upsert(
      { patient_id: patientId, kind, content_enc: await v.encText(html), updated_at: new Date().toISOString() }, { onConflict: 'patient_id,kind' })
    if (error) throw error; qc.invalidateQueries({ queryKey: ['record', patientId, kind] }) }} /></div>
}
