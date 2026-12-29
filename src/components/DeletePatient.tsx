import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Patient } from '../lib/types'

export default function DeletePatient({ patient }: { patient: Patient }) {
  const qc = useQueryClient(); const navigate = useNavigate()
  const [open, setOpen] = useState(false); const [typed, setTyped] = useState('')
  const records = useQuery({ enabled: open, queryKey: ['prontuario-count', patient.id], gcTime: 0, queryFn: async () => {
    const { count, error } = await supabase.from('session_docs').select('id', { count: 'exact', head: true }).eq('patient_id', patient.id).eq('kind', 'prontuario'); if (error) throw error
    return count ?? 0 } })
  const remove = useMutation({ meta: { done: 'Paciente excluído' }, mutationFn: async () => {
    const { data: paths, error } = await supabase.rpc('delete_patient', { p_patient: patient.id }); if (error) throw error
    if (!paths?.length) return
    const { error: storageError } = await supabase.storage.from('documents').remove(paths)
    if (storageError) alert('O paciente foi excluído, mas os arquivos dele não puderam ser apagados do armazenamento. Eles continuam criptografados.')
  }, onSuccess: () => { navigate('/pacientes', { replace: true }); qc.invalidateQueries() } })
  const submit = (e: FormEvent) => { e.preventDefault(); remove.mutate() }

  if (!open) return <button className="link danger" onClick={() => setOpen(true)}>Excluir paciente</button>
  return <form className="card danger-zone" onSubmit={submit}><h3 className="card-title">Excluir paciente</h3>
    {records.isLoading ? <p>Carregando…</p>
      : records.error ? <p className="err">Não foi possível verificar o prontuário deste paciente. Tente de novo.</p>
      : records.data ? <p>Este paciente tem prontuário, que precisa ser guardado por no mínimo 5 anos (Res. CFP 01/2009). Por isso não pode ser excluído. Use <b>Arquivar paciente</b>: ele sai da lista e o histórico fica guardado.</p>
      : <><p>Apaga <b>para sempre</b> os dados, as sessões da agenda, os pagamentos dessas sessões no Financeiro, a anamnese, a conceituação, as notas, os testes e os arquivos. Não dá para desfazer. Se quiser só tirar da lista, use Arquivar paciente.</p>
        <label htmlFor="confirm-name">Para confirmar, digite o nome do paciente: <b>{patient.full_name}</b></label>
        <input id="confirm-name" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} />
        {remove.error && <p className="err" role="alert">{(remove.error as Error).message}</p>}</>}
    <p className="row">{records.data === 0 && <button className="danger" disabled={typed.trim() !== patient.full_name.trim() || remove.isPending}>{remove.isPending ? 'Excluindo…' : 'Excluir para sempre'}</button>}
      <button type="button" className="ghost" onClick={() => { setOpen(false); setTyped(''); remove.reset() }}>Voltar</button></p>
  </form>
}
