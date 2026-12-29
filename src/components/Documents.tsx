import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useVault } from '../lib/vault'
import { useAuth } from '../lib/useAuth'

const TEXT = {
  document: { button: 'Enviar arquivo', empty: 'Nenhum arquivo enviado.' },
  contract: { button: 'Enviar contrato', empty: 'Nenhum contrato enviado.' },
}

export default function Documents({ patientId, kind }: { patientId: string; kind: keyof typeof TEXT }) {
  const v = useVault(); const qc = useQueryClient(); const { session } = useAuth(); const [err, setErr] = useState('')
  const queryKey = ['docs', patientId, kind]
  const list = useQuery({ queryKey, queryFn: async () => {
    const { data, error } = await supabase.from('patient_documents').select('*').eq('patient_id', patientId).eq('kind', kind).order('created_at', { ascending: false }); if (error) throw error
    return Promise.all(data.map(async d => ({ ...d, name: await v.decText(d.name_enc) }))) } })
  const upload = useMutation({ meta: { done: 'Arquivo salvo' }, mutationFn: async (f: File) => {
    const path = `${session!.user.id}/${crypto.randomUUID()}`
    const bytes = await v.encFile(new Uint8Array(await f.arrayBuffer()))
    const { error } = await supabase.storage.from('documents').upload(path, new Blob([bytes as BlobPart]), { contentType: 'application/octet-stream' }); if (error) throw error
    const { error: e2 } = await supabase.from('patient_documents').insert({ patient_id: patientId, kind, name_enc: await v.encText(f.name), path }); if (e2) throw e2
  }, onSuccess: () => qc.invalidateQueries({ queryKey }), onError: e => setErr((e as Error).message) })
  async function open(d: { path: string; name: string }) {
    const { data, error } = await supabase.storage.from('documents').download(d.path); if (error) return setErr(error.message)
    const plain = await v.decFile(new Uint8Array(await data.arrayBuffer()))
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([plain as BlobPart])); a.download = d.name; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const remove = useMutation({ meta: { done: 'Arquivo excluído' }, mutationFn: async (d: { id: string; path: string }) => {
    const { error } = await supabase.storage.from('documents').remove([d.path]); if (error) throw error
    const { error: rowError } = await supabase.from('patient_documents').delete().eq('id', d.id); if (rowError) throw rowError
  }, onSuccess: () => qc.invalidateQueries({ queryKey }), onError: e => setErr((e as Error).message) })
  return <div className="card"><p className="mut">Os arquivos são criptografados no seu navegador antes do envio.</p>
    <label className="file-button">{upload.isPending ? 'Enviando…' : TEXT[kind].button}
      <input type="file" disabled={upload.isPending} onChange={e => { const f = e.target.files?.[0]; if (f) { setErr(''); upload.mutate(f) } e.target.value = '' }} /></label>
    {list.error && <p className="err">Não foi possível carregar os arquivos.</p>}{list.data?.length === 0 && <p className="mut">{TEXT[kind].empty}</p>}{err && <p className="err">{err}</p>}
    <table><tbody>{list.data?.map(d => <tr key={d.id}><td>{d.name}</td><td>{new Date(d.created_at).toLocaleDateString('pt-BR')}</td>
      <td><button className="ghost" onClick={() => open(d)}>Baixar</button> <button className="link" onClick={() => confirm('Excluir arquivo?') && remove.mutate(d)}>excluir</button></td></tr>)}</tbody></table></div>
}
