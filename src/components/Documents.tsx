import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useVault } from '../lib/vault'
import { useAuth } from '../lib/useAuth'

export default function Documents({ patientId }: { patientId: string }) {
  const v = useVault(); const qc = useQueryClient(); const { session } = useAuth(); const [err, setErr] = useState('')
  const list = useQuery({ queryKey: ['docs', patientId], queryFn: async () => {
    const { data, error } = await supabase.from('patient_documents').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }); if (error) throw error
    return Promise.all(data.map(async d => ({ ...d, name: await v.decText(d.name_enc) }))) } })
  const upload = useMutation({ mutationFn: async (f: File) => {
    const path = `${session!.user.id}/${crypto.randomUUID()}`
    const bytes = await v.encFile(new Uint8Array(await f.arrayBuffer()))
    const { error } = await supabase.storage.from('documents').upload(path, new Blob([bytes as BlobPart]), { contentType: 'application/octet-stream' }); if (error) throw error
    const { error: e2 } = await supabase.from('patient_documents').insert({ patient_id: patientId, name_enc: await v.encText(f.name), path }); if (e2) throw e2
  }, onSuccess: () => qc.invalidateQueries({ queryKey: ['docs', patientId] }), onError: e => setErr((e as Error).message) })
  async function open(d: { path: string; name: string }) {
    const { data, error } = await supabase.storage.from('documents').download(d.path); if (error) return setErr(error.message)
    const plain = await v.decFile(new Uint8Array(await data.arrayBuffer()))
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([plain as BlobPart])); a.download = d.name; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  async function remove(d: { id: string; path: string }) {
    await supabase.storage.from('documents').remove([d.path]); await supabase.from('patient_documents').delete().eq('id', d.id)
    qc.invalidateQueries({ queryKey: ['docs', patientId] })
  }
  return <div className="card"><p className="mut">Os arquivos são criptografados no seu navegador antes do envio.</p>
    <input type="file" onChange={e => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = '' }} />
    {upload.isPending && <p>Enviando…</p>}{err && <p className="err">{err}</p>}
    <table><tbody>{list.data?.map(d => <tr key={d.id}><td>{d.name}</td><td>{new Date(d.created_at).toLocaleDateString('pt-BR')}</td>
      <td><button className="ghost" onClick={() => open(d)}>Baixar</button> <button className="link" onClick={() => confirm('Excluir arquivo?') && remove(d)}>excluir</button></td></tr>)}</tbody></table></div>
}
