import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { watermarkUrl } from '../lib/brand'
import { printProntuario } from '../lib/printDoc'
import { AMENDMENT_FIELDS, docTitle, FIELDS, fieldsToHtml, htmlToFields, htmlToText, LOCK_MS, nextNumber, recordHtml, wholeRecord, withAmendments, type SessionDoc } from '../lib/prontuario'
import { supabase } from '../lib/supabase'
import type { Patient } from '../lib/types'
import { useProfile } from '../lib/useProfile'
import { sessionDocsKey, useSessionDocs } from '../lib/useSessionDocs'
import { useVault } from '../lib/vault'
import DocEditor from './DocEditor'
import Logo from './Logo'
import ProntuarioForm, { type FormMode, type RecordValues } from './ProntuarioForm'

interface Editing { mode: FormMode; doc?: SessionDoc; initial: RecordValues }
interface Write { mode: FormMode; doc?: SessionDoc; kind: 'prontuario' | 'rascunho'; values: RecordValues; html: string }

const maskCpf = (cpf: string) => cpf.replace(/\d(?=(?:\D*\d){2})/g, '•')
const unlockUntil = (doc: SessionDoc) => new Date(doc.created_at).getTime() + LOCK_MS
const valuesOf = (doc: SessionDoc, fields = {}): RecordValues => ({ date: doc.session_date, event: doc.event, number: doc.session_number, fields })

/** Documento oficial: rascunho à parte, edição só nas primeiras 24h (o banco confere) e depois apenas adendos. */
export default function Prontuario({ patient }: { patient: Patient }) {
  const v = useVault(); const qc = useQueryClient(); const { profile } = useProfile(); const queryKey = sessionDocsKey(patient.id, 'prontuario')
  const docs = useSessionDocs(patient.id, 'prontuario'); const notes = useSessionDocs(patient.id, 'note')
  const [editing, setEditing] = useState<Editing | null>(null); const [error, setError] = useState(''); const [now] = useState(() => Date.now())
  const all = docs.data ?? []; const official = all.filter(d => d.kind === 'prontuario'); const drafts = all.filter(d => d.kind === 'rascunho')
  // Quando o formulário sai da tela sem salvar nem cancelar (troca de aba), o texto vira rascunho.
  const closing = useRef(false)
  const open = (next: Editing) => { closing.current = false; setError(''); setEditing(next) }

  const write = useMutation({ mutationFn: async ({ mode, doc, kind, values, html }: Write) => {
    const row = { kind, session_date: values.date, event: values.event, session_number: values.event === 'sessao' && mode !== 'amend' ? values.number : null, content_enc: await v.encText(html) }
    const { error } = mode === 'edit' || mode === 'draft'
      ? await supabase.from('session_docs').update({ ...row, updated_at: new Date().toISOString() }).eq('id', doc!.id)
      : await supabase.from('session_docs').insert({ ...row, patient_id: patient.id, amends: mode === 'amend' ? doc!.id : null })
    if (error) throw error
  }, onMutate: () => setError(''), onSuccess: () => { qc.invalidateQueries({ queryKey }); setEditing(null) }, onError: (e: Error & { code?: string }, { mode, doc, html }) => {
    closing.current = false
    if (mode === 'edit' && e.message.includes('bloqueado')) {
      setEditing({ mode: 'amend', doc, initial: { ...valuesOf(doc!), fields: { complemento: htmlToText(html) } } })
      return setError('As 24 horas terminaram enquanto você editava. O registro original não mudou, e o seu texto virou esta proposta de adendo: ajuste e registre.')
    }
    setError(e.code === '23505' ? 'Já existe uma sessão com esse número. Confira o número e tente de novo.' : e.message)
  } })
  const discard = useMutation({ meta: { done: 'Rascunho descartado' }, mutationFn: async (id: string) => { const { error } = await supabase.from('session_docs').delete().eq('id', id).eq('kind', 'rascunho'); if (error) throw error },
    onSuccess: () => qc.invalidateQueries({ queryKey }), onError: e => setError(e.message) })
  const submit = (kind: Write['kind'], values: RecordValues) => {
    if (closing.current) return
    closing.current = true
    write.mutate({ mode: editing!.mode, doc: editing!.doc, kind, values, html: fieldsToHtml(values.fields, editing!.mode === 'amend' ? AMENDMENT_FIELDS : FIELDS) })
  }
  const fieldsOf = (doc: SessionDoc) => htmlToFields(doc.html, doc.amends ? AMENDMENT_FIELDS : FIELDS)
  const editable = editing && (editing.mode !== 'edit' || !editing.doc!.amends) && (!editing.doc || editing.mode === 'amend' || fieldsOf(editing.doc))

  return <>
    <div className="row no-print"><h3 style={{ flex: 1, margin: 0 }}>Prontuário</h3>
      {official.length > 0 && <button className="ghost" onClick={() => printProntuario(patient, official, true, profile)}>Prontuário completo (PDF)</button>}
      <button disabled={!docs.data || !!editing} onClick={() => open({ mode: 'new', initial: { date: format(new Date(), 'yyyy-MM-dd'), event: 'sessao', number: nextNumber(all), fields: {} } })}>Novo registro</button></div>
    <p className="mut no-print">Documento oficial: pode ser editado nas primeiras 24 horas depois de registrado. Depois fica bloqueado, e correções viram adendos. Não pode ser excluído.</p>
    {docs.error && <p className="err" role="alert">Não foi possível abrir o prontuário. Recarregue a página para tentar de novo.</p>}
    {error && !editing && <p className="err" role="alert">{error}</p>}
    {editing && (editable
      ? <ProntuarioForm key={editing.mode + (editing.doc?.id ?? '')} mode={editing.mode} initial={editing.initial} notes={notes.data ?? []} busy={write.isPending} error={error}
        onRegister={values => submit('prontuario', values)} onDraft={values => submit('rascunho', values)} onLeave={values => submit('rascunho', values)} onCancel={() => { closing.current = true; setEditing(null) }} />
      : <div className="card no-print"><div className="row"><b style={{ flex: 1 }}>{docTitle(editing.doc!)}</b><button className="link" onClick={() => setEditing(null)}>cancelar</button></div>{error && <p className="err" role="alert">{error}</p>}
        <DocEditor initial={editing.doc!.html} onSave={html => write.mutateAsync({ mode: editing.mode, doc: editing.doc, kind: editing.doc!.kind as Write['kind'], values: editing.initial, html })} /></div>)}

    {drafts.filter(d => d.id !== editing?.doc?.id).map(d => <article key={d.id} className="card record-draft no-print"><div className="row"><b>{docTitle({ ...d, session_number: null })}</b><span className="badge">Rascunho</span></div>
      <div className="doc" dangerouslySetInnerHTML={{ __html: recordHtml(d) }} />
      <div className="row"><button className="ghost" disabled={!!editing} onClick={() => open({ mode: 'draft', doc: d, initial: valuesOf({ ...d, session_number: d.session_number ?? (d.event === 'sessao' ? nextNumber(all) : null) }, fieldsOf(d) ?? {}) })}>Continuar</button>
        <button className="link" disabled={!!editing} onClick={() => confirm('Descartar este rascunho? Não dá para desfazer.') && discard.mutate(d.id)}>descartar</button></div></article>)}

    {withAmendments(official, true).map(d => { const locked = now > unlockUntil(d); const original = d.amends && official.find(x => x.id === d.amends)
      return <article key={d.id} className="card sheet"><div className="wm" style={{ backgroundImage: watermarkUrl() }} />
        <header className="sheet-head"><div><Logo variant="horizontal" width={250} />{profile.crp && <><br />{profile.crp}</>}</div>
          <div style={{ textAlign: 'right' }}>PRONTUÁRIO PSICOLÓGICO<br />Paciente: <b>{patient.full_name}</b><br />CPF: {maskCpf(patient.cpf)}</div></header>
        <div className="row"><b>{docTitle(d)}</b>{original && <span className="badge">ref. {docTitle(original)}</span>}
          <span className="badge no-print">{locked ? 'Bloqueado para edição' : `Editável até ${format(unlockUntil(d), 'dd/MM HH:mm')}`}</span>{official.some(x => x.amends === d.id) && <span className="badge no-print">Com adendo</span>}</div>
        <div className="doc record-text" dangerouslySetInnerHTML={{ __html: recordHtml(d) }} />
        <footer className="sheet-foot">______________________________<br />{profile.full_name}{profile.crp && <><br />Psicóloga • {profile.crp}</>}</footer>
        <div className="row no-print">{locked ? <button className="ghost" disabled={!!editing} onClick={() => open({ mode: 'amend', doc: d, initial: { ...valuesOf(d), number: null } })}>Adicionar adendo</button>
          : <button className="ghost" disabled={!!editing} onClick={() => open({ mode: 'edit', doc: d, initial: valuesOf(d, fieldsOf(d) ?? {}) })}>Editar</button>}
          <button className="ghost" onClick={() => printProntuario(patient, wholeRecord(official, d), false, profile)}>Imprimir / PDF</button></div></article> })}
    {docs.data && !all.length && !editing && <p className="mut">Nenhum registro ainda.</p>}
  </>
}
