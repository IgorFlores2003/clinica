import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import DOMPurify from 'dompurify'
import { format } from 'date-fns'
import { supabase } from '../lib/supabase'
import { useVault } from '../lib/vault'
import { watermarkUrl } from '../lib/brand'
import Logo from './Logo'
import { printProntuario, type SheetRow } from '../lib/printDoc'
import type { Patient } from '../lib/types'
import { useProfile } from '../lib/useProfile'
import DocEditor from './DocEditor'

const TEMPLATE = '<h3>Resumo da sessão</h3><p><br></p><h3>Demanda / queixa</h3><p><br></p><h3>Intervenções</h3><p><br></p><h3>Encaminhamentos</h3><p><br></p>'
const LOCK_MS = 24 * 3600 * 1000
const today = () => format(new Date(), 'yyyy-MM-dd')
const br = (d: string) => new Date(d + 'T12:00').toLocaleDateString('pt-BR')

type Editing = { mode: 'new' } | { mode: 'edit'; row: SheetRow } | { mode: 'amend'; row: SheetRow }

/** kind="note": notas privadas (editáveis). kind="prontuario": documento legal — sem exclusão, edição só nas 1ªs 24h, depois adendo. */
export default function SessionDocs({ patient, kind }: { patient: Patient; kind: 'note' | 'prontuario' }) {
  const v = useVault(); const qc = useQueryClient(); const key = ['sdocs', patient.id, kind]
  const isPr = kind === 'prontuario'; const { profile } = useProfile()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [draft, setDraft] = useState(''); const [date, setDate] = useState(today()); const [err, setErr] = useState('')

  const load = async (k: string) => {
    const { data, error } = await supabase.from('session_docs').select('id, session_date, content_enc, created_at, amends')
      .eq('patient_id', patient.id).eq('kind', k).order('session_date', { ascending: false }).order('created_at', { ascending: false })
    if (error) throw error
    return Promise.all(data.map(async r => ({ id: r.id, session_date: r.session_date, created_at: r.created_at, amends: r.amends, html: await v.decText(r.content_enc) })))
  }
  const rows = useQuery({ queryKey: key, queryFn: () => load(kind) })
  const notes = useQuery({ enabled: isPr, queryKey: ['sdocs', patient.id, 'note'], queryFn: () => load('note') })

  const save = useMutation({ mutationFn: async (html: string) => {
    setErr(''); const content_enc = await v.encText(html)
    const q = editing?.mode === 'edit'
      ? supabase.from('session_docs').update({ session_date: date, content_enc, updated_at: new Date().toISOString() }).eq('id', editing.row.id)
      : supabase.from('session_docs').insert({ patient_id: patient.id, kind, session_date: date, content_enc, amends: editing?.mode === 'amend' ? editing.row.id : null })
    const { error } = await q; if (error) throw error
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: key }); setEditing(null) }, onError: e => setErr((e as Error).message) })
  const del = useMutation({ meta: { done: 'Nota excluída' }, mutationFn: async (id: string) => { const { error } = await supabase.from('session_docs').delete().eq('id', id); if (error) throw error },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }), onError: e => setErr((e as Error).message) })

  const open = (e: Editing, html: string, d = today()) => { setEditing(e); setDraft(html); setDate(d); setErr('') }
  const locked = (r: SheetRow) => isPr && Date.now() - new Date(r.created_at).getTime() > LOCK_MS
  const byId = new Map((rows.data ?? []).map(r => [r.id, r]))

  return (<>
    <div className="row no-print"><h3 style={{ flex: 1, margin: 0 }}>{isPr ? 'Prontuário' : 'Notas de sessão'}</h3>
      {isPr && !!rows.data?.length && <button className="ghost" onClick={() => printProntuario(patient, rows.data!, true, profile)}>Prontuário completo (PDF)</button>}
      <button onClick={() => open({ mode: 'new' }, isPr ? TEMPLATE : '')}>Novo registro</button></div>
    <p className="mut no-print">{isPr
      ? 'Documento oficial: pode ser editado nas primeiras 24h; depois fica bloqueado e correções viram adendos. Não pode ser excluído.'
      : 'Só você vê isto. Cole transcrições, crenças, próximos passos…'}</p>
    {err && <p className="err">{err}</p>}

    {editing && <div className="card no-print">
      <div className="row">
        {editing.mode === 'amend' && <span className="badge">Adendo ao registro de {br(editing.row.session_date)}</span>}
        <label style={{ margin: 0 }}>Data da sessão</label><input type="date" style={{ width: 'auto' }} value={date} onChange={e => setDate(e.target.value)} />
        {isPr && editing.mode === 'new' && !!notes.data?.length && <select style={{ width: 'auto' }} defaultValue="" onChange={e => {
          const n = notes.data!.find(x => x.id === e.target.value)
          if (n) { setDate(n.session_date); setDraft(`${TEMPLATE}<hr><p><i>Rascunho a partir da nota de ${br(n.session_date)} — resuma e remova o que for íntimo:</i></p>${n.html}`) } }}>
          <option value="">Importar de uma nota…</option>{notes.data.map(n => <option key={n.id} value={n.id}>{br(n.session_date)}</option>)}</select>}
        <button className="link" onClick={() => setEditing(null)}>cancelar</button></div>
      <DocEditor key={draft} initial={draft} onSave={h => save.mutateAsync(h)} />
    </div>}

    {rows.data?.map(r => <article key={r.id} className={isPr ? 'card sheet' : 'card'}>
      {isPr && <div className="wm" style={{ backgroundImage: watermarkUrl() }} />}
      {isPr && <header className="sheet-head"><div><Logo variant="horizontal" width={250} />{profile.crp && <><br />{profile.crp}</>}</div>
        <div style={{ textAlign: 'right' }}>PRONTUÁRIO PSICOLÓGICO<br />Paciente: <b>{patient.full_name}</b><br />CPF: {patient.cpf}</div></header>}
      <div className="row"><b>{r.amends ? 'Adendo — ' : ''}Sessão de {br(r.session_date)}</b>
        {r.amends && byId.get(r.amends) && <span className="badge">ref. registro de {br(byId.get(r.amends)!.session_date)}</span>}
        {locked(r) && <span className="badge no-print">🔒 bloqueado</span>}</div>
      <div className="doc" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(r.html) }} />
      {isPr && <footer className="sheet-foot">______________________________<br />{[profile.full_name, profile.crp].filter(Boolean).join(' / ')}</footer>}
      <div className="row no-print">
        {!locked(r) && <button className="ghost" onClick={() => open({ mode: 'edit', row: r }, r.html, r.session_date)}>Editar</button>}
        {isPr && locked(r) && <button className="ghost" onClick={() => open({ mode: 'amend', row: r }, `<p><b>Adendo ao registro de ${br(r.session_date)}:</b></p><p><br></p>`, r.session_date)}>Adendo</button>}
        {isPr && <button className="ghost" onClick={() => printProntuario(patient, [r], false, profile)}>Imprimir / PDF</button>}
        {!isPr && <button className="link" onClick={() => confirm('Excluir esta nota?') && del.mutate(r.id)}>excluir</button>}
      </div>
    </article>)}
  </>)
}
