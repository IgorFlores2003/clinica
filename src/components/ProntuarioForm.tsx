import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AMENDMENT_FIELDS, brDay, EVENTS, FIELDS, htmlToText, isFilled, summaryLabel, type Fields, type RecordEvent, type SessionDoc } from '../lib/prontuario'
import HelpBalloon from './HelpBalloon'

export interface RecordValues { date: string; event: RecordEvent; number: number | null; fields: Fields }
export type FormMode = 'new' | 'draft' | 'edit' | 'amend'

export default function ProntuarioForm({ mode, initial, notes, busy, error, onRegister, onDraft, onLeave, onCancel }: {
  mode: FormMode; initial: RecordValues; notes: SessionDoc[]; busy: boolean; error: string; onRegister: (v: RecordValues) => void; onDraft: (v: RecordValues) => void; onLeave: (v: RecordValues) => void; onCancel: () => void }) {
  const [values, setValues] = useState(initial); const [noteId, setNoteId] = useState('')
  const form = useRef<HTMLFormElement>(null); const canDraft = mode === 'new' || mode === 'draft'
  const dirty = values !== initial && isFilled(values.fields)
  const latest = useRef({ values, keep: false, onLeave })
  useEffect(() => { latest.current = { values, keep: dirty && canDraft, onLeave } })
  useEffect(() => () => { const { values, keep, onLeave } = latest.current; if (keep) onLeave(values) }, [])
  useEffect(() => { form.current?.scrollIntoView({ block: 'start' }) }, [])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const set = (patch: Partial<RecordValues>) => setValues(v => ({ ...v, ...patch }))
  const setField = (id: string, text: string) => setValues(v => ({ ...v, fields: { ...v.fields, [id]: text } }))
  const note = notes.find(n => n.id === noteId)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!isFilled(values.fields)) return alert('Escreva pelo menos um campo antes de registrar.')
    onRegister(values)
  }
  const cancel = () => { if (!dirty || confirm('Fechar sem salvar o que você escreveu?')) onCancel() }
  const field = (f: typeof FIELDS[number]) => { const label = f.id === 'resumo' ? summaryLabel(values.event) : f.label; return <div key={f.id} className="anam-field"><div className="dcc-head"><label htmlFor={`record-${f.id}`}>{label}</label><HelpBalloon id={`help-${f.id}`} label={label} help={f.help} example={f.example} /></div>
    <div className="dcc-grow" data-value={values.fields[f.id]}><textarea id={`record-${f.id}`} value={values.fields[f.id] ?? ''} onChange={e => setField(f.id, e.target.value)} /></div></div> }

  return <form ref={form} className="card no-print" onSubmit={submit}>
    <h3 className="card-title">{{ new: 'Novo registro', draft: 'Rascunho', edit: 'Editar registro', amend: 'Adendo' }[mode]}</h3>
    {mode === 'amend' ? AMENDMENT_FIELDS.map(field) : <>
      <div className="grid"><div><label htmlFor="record-event">Tipo</label><select id="record-event" value={values.event} onChange={e => set({ event: e.target.value as RecordEvent })}>{Object.entries(EVENTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
        <div><label htmlFor="record-date">Data</label><input id="record-date" type="date" required value={values.date} onChange={e => set({ date: e.target.value })} /></div>
        {values.event === 'sessao' && <div><label htmlFor="record-number">Sessão nº</label><input id="record-number" type="number" min={1} max={9999} value={values.number ?? ''} onChange={e => set({ number: e.target.value ? +e.target.value : null })} /></div>}</div>
      {values.event === 'sessao' && <p className="mut hint">O número segue o último registro. Ajuste se o acompanhamento começou antes do site, ou deixe vazio.</p>}
      {notes.length > 0 && canDraft && <><label htmlFor="record-note">Consultar uma nota enquanto escreve</label><select id="record-note" className="record-pick" value={noteId} onChange={e => setNoteId(e.target.value)}><option value="">Nenhuma</option>{notes.map(n => <option key={n.id} value={n.id}>{brDay(n.session_date)}</option>)}</select></>}
      {note && <div className="record-note"><p>{htmlToText(note.html)}</p><button type="button" className="ghost" onClick={() => setField('resumo', [values.fields.resumo, htmlToText(note.html)].filter(Boolean).join('\n\n'))}>Copiar para o resumo</button>
        <span className="mut hint">A nota não entra no registro. Se copiar, resuma e tire o que for íntimo.</span></div>}
      {FIELDS.filter(f => !f.extra).map(field)}
      <details className="more" open={FIELDS.some(f => f.extra && initial.fields[f.id])}><summary>Mais campos clínicos</summary>{FIELDS.filter(f => f.extra).map(field)}</details></>}
    {error && <p className="err" role="alert">{error}</p>}
    <div className="row plan-form-end"><button disabled={busy}>{busy ? 'Salvando…' : mode === 'edit' ? 'Salvar alterações' : mode === 'amend' ? 'Registrar adendo' : 'Registrar no prontuário'}</button>
      {canDraft && <button type="button" className="ghost" disabled={busy} onClick={() => onDraft(values)}>Salvar rascunho</button>}<button type="button" className="link" onClick={cancel}>Cancelar</button></div>
    {canDraft && <p className="mut hint">O rascunho pode ser mudado ou descartado e não entra no prontuário. Depois de registrado, são 24 horas para editar; não dá para excluir.</p>}
  </form>
}
