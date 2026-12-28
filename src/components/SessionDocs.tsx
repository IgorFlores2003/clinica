import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import DOMPurify from 'dompurify'
import { supabase } from '../lib/supabase'
import { useVault } from '../lib/vault'
import { BRAND } from '../lib/brand'
import type { Patient } from '../lib/types'
import DocEditor from './DocEditor'

interface Row { id: string; session_date: string; html: string }
const TEMPLATE = '<h3>Resumo da sessão</h3><p><br></p><h3>Demanda / queixa</h3><p><br></p><h3>Intervenções</h3><p><br></p><h3>Encaminhamentos</h3><p><br></p>'

/** kind="note": notas privadas. kind="prontuario": documento legal com marca d'água e impressão/PDF. */
export default function SessionDocs({ patient, kind }: { patient: Patient; kind: 'note' | 'prontuario' }) {
  const v = useVault(); const qc = useQueryClient(); const key = ['sdocs', patient.id, kind]
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [draft, setDraft] = useState(''); const [date, setDate] = useState(new Date().toISOString().slice(0, 10))

  const rows = useQuery({ queryKey: key, queryFn: async () => {
    const { data, error } = await supabase.from('session_docs').select('id, session_date, content_enc').eq('patient_id', patient.id).eq('kind', kind).order('session_date', { ascending: false })
    if (error) throw error
    return Promise.all(data.map(async r => ({ id: r.id, session_date: r.session_date, html: await v.decText(r.content_enc) }))) } })
  // Para o prontuário, oferece as notas como ponto de partida (cópia manual, sem sair do navegador)
  const notes = useQuery({ enabled: kind === 'prontuario', queryKey: ['sdocs', patient.id, 'note'], queryFn: async () => {
    const { data } = await supabase.from('session_docs').select('id, session_date, content_enc').eq('patient_id', patient.id).eq('kind', 'note').order('session_date', { ascending: false })
    return Promise.all((data ?? []).map(async r => ({ id: r.id, session_date: r.session_date, html: await v.decText(r.content_enc) }))) } })

  const save = useMutation({ mutationFn: async (html: string) => {
    const content_enc = await v.encText(html)
    const q = editing === 'new' || !editing ? supabase.from('session_docs').insert({ patient_id: patient.id, kind, session_date: date, content_enc })
      : supabase.from('session_docs').update({ session_date: date, content_enc, updated_at: new Date().toISOString() }).eq('id', editing.id)
    const { error } = await q; if (error) throw error }, onSuccess: () => qc.invalidateQueries({ queryKey: key }) })
  const del = useMutation({ mutationFn: async (id: string) => { await supabase.from('session_docs').delete().eq('id', id) },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }) })

  const start = (r: Row | 'new', html: string) => { setEditing(r); setDraft(html); setDate(r === 'new' ? new Date().toISOString().slice(0, 10) : r.session_date) }
  const title = kind === 'note' ? 'Notas de sessão' : 'Prontuário'

  return (<>
    <div className="row no-print"><h3 style={{ flex: 1 }}>{title}</h3>
      <button onClick={() => start('new', kind === 'prontuario' ? TEMPLATE : '')}>Novo registro</button></div>
    {kind === 'note' && <p className="mut no-print">Só você vê isto. Cole transcrições, crenças, próximos passos…</p>}
    {editing && <div className="card no-print">
      <div className="row"><label>Data da sessão</label><input type="date" style={{ width: 'auto' }} value={date} onChange={e => setDate(e.target.value)} />
        {kind === 'prontuario' && notes.data?.length ? <select style={{ width: 'auto' }} defaultValue="" onChange={e => { const n = notes.data!.find(x => x.id === e.target.value); if (n) { setDraft(`${TEMPLATE}<hr><p><i>Rascunho a partir da nota de ${n.session_date} — resuma e remova o que for íntimo:</i></p>${n.html}`) } }}>
          <option value="">Importar de uma nota…</option>{notes.data.map(n => <option key={n.id} value={n.id}>{n.session_date}</option>)}</select> : null}
        <button className="link" onClick={() => setEditing(null)}>cancelar</button></div>
      <DocEditor key={draft} initial={draft} onSave={async h => { await save.mutateAsync(h) }} />
    </div>}
    {rows.data?.map(r => <article key={r.id} className={kind === 'prontuario' ? 'card sheet' : 'card'}>
      {kind === 'prontuario' && <header className="sheet-head"><div><b style={{ color: BRAND.color, fontSize: 20 }}>{BRAND.name}</b><br />{BRAND.crp} · {BRAND.subtitle}</div>
        <div style={{ textAlign: 'right' }}>PRONTUÁRIO PSICOLÓGICO<br />Paciente: <b>{patient.full_name}</b><br />CPF: {patient.cpf}</div></header>}
      <b>Sessão de {new Date(r.session_date + 'T12:00').toLocaleDateString('pt-BR')}</b>
      <div className="doc" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(r.html) }} />
      {kind === 'prontuario' && <footer className="sheet-foot">______________________________<br />{BRAND.name} — {BRAND.crp}</footer>}
      <div className="row no-print"><button className="ghost" onClick={() => start(r, r.html)}>Editar</button>
        {kind === 'prontuario' && <button className="ghost" onClick={e => { document.querySelectorAll('.sheet').forEach(x => x.classList.remove('print-me')); e.currentTarget.closest('.sheet')?.classList.add('print-me'); window.print() }}>Imprimir / PDF</button>}
        <button className="link" onClick={() => confirm('Excluir este registro?') && del.mutate(r.id)}>excluir</button></div>
    </article>)}
  </>)
}
