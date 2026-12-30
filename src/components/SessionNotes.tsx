import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { brDay, type SessionDoc } from '../lib/prontuario'
import { supabase } from '../lib/supabase'
import { sessionDocsKey, useSessionDocs } from '../lib/useSessionDocs'
import { useVault } from '../lib/vault'
import DocEditor, { clean } from './DocEditor'

const today = () => format(new Date(), 'yyyy-MM-dd')

/** Notas privadas da psicóloga, sempre editáveis. */
export default function SessionNotes({ patientId }: { patientId: string }) {
  const v = useVault(); const qc = useQueryClient(); const queryKey = sessionDocsKey(patientId, 'note')
  const notes = useSessionDocs(patientId, 'note')
  const [editing, setEditing] = useState<SessionDoc | 'new' | null>(null); const [date, setDate] = useState(today())
  const save = useMutation({ mutationFn: async (html: string) => {
    const values = { session_date: date, content_enc: await v.encText(html) }
    const { error } = editing && editing !== 'new'
      ? await supabase.from('session_docs').update({ ...values, updated_at: new Date().toISOString() }).eq('id', editing.id)
      : await supabase.from('session_docs').insert({ ...values, patient_id: patientId, kind: 'note' })
    if (error) throw error
  }, onSuccess: () => { qc.invalidateQueries({ queryKey }); setEditing(null) } })
  const remove = useMutation({ meta: { done: 'Nota excluída' }, mutationFn: async (id: string) => { const { error } = await supabase.from('session_docs').delete().eq('id', id); if (error) throw error },
    onSuccess: () => qc.invalidateQueries({ queryKey }) })
  const open = (note: SessionDoc | 'new') => { save.reset(); setDate(note === 'new' ? today() : note.session_date); setEditing(note) }
  const error = notes.error ?? save.error ?? remove.error

  return <>
    <div className="row"><h3 style={{ flex: 1, margin: 0 }}>Notas de sessão</h3><button onClick={() => open('new')}>Novo registro</button></div>
    <p className="mut">Só você vê isto. Cole transcrições, crenças, próximos passos…</p>
    {error && <p className="err" role="alert">{(error as Error).message}</p>}
    {editing && <div className="card"><div className="row"><label htmlFor="note-date" style={{ margin: 0 }}>Data da sessão</label><input id="note-date" type="date" className="auto" value={date} onChange={e => setDate(e.target.value)} />
      <button className="link" onClick={() => setEditing(null)}>cancelar</button></div>
      <DocEditor key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? '' : editing.html} onSave={html => save.mutateAsync(html)} /></div>}
    {notes.data?.map(n => <article key={n.id} className="card"><b>Sessão de {brDay(n.session_date)}</b><div className="doc" dangerouslySetInnerHTML={{ __html: clean(n.html) }} />
      <div className="row"><button className="ghost" onClick={() => open(n)}>Editar</button><button className="link" onClick={() => confirm('Excluir esta nota?') && remove.mutate(n.id)}>excluir</button></div></article>)}
  </>
}
