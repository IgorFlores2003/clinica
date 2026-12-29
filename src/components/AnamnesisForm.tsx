import { useEffect, useState } from 'react'
import { countFilled, isFilled, newRow, REFERENCES, searchFields, SECTIONS, USAGE, type AnamnesisData, type Answer, type AnswerRow } from '../lib/anamnesis'
import { printAs } from '../lib/printAs'
import { useDraft } from '../lib/useDraft'
import { useProfile } from '../lib/useProfile'
import AnamnesisField from './AnamnesisField'
import DocEditor, { clean } from './DocEditor'
import DraftActions from './DraftActions'
import Letterhead from './Letterhead'

const NOTES = 'notes'; const HELP = 'help'
const GROUPS = [...new Set(SECTIONS.map(s => s.group))]
const EXTRA = [[NOTES, 'Anotações livres'], [HELP, 'Como usar e fontes']]
const URGENT = ['E', 'F', 'S']

export default function AnamnesisForm({ patientName, initial, onSave }: { patientName: string; initial: AnamnesisData; onSave: (data: AnamnesisData) => Promise<void> }) {
  const { values, setValues, dirty, status, save } = useDraft(initial, onSave, 'A anamnese não foi salva. Volte a essa aba e clique em Salvar.')
  const { profile } = useProfile()
  const [current, setCurrent] = useState(initial.notes && !Object.keys(initial.rows).length ? NOTES : SECTIONS[0].id)
  const [search, setSearch] = useState(''); const [target, setTarget] = useState<{ id: string } | null>(null)
  const [blank] = useState(() => Object.fromEntries(SECTIONS.map(s => [s.id, [newRow()]])))
  const rowsOf = (id: string) => values.rows[id] ?? blank[id]
  const position = SECTIONS.findIndex(s => s.id === current); const section = SECTIONS[position]
  const found = searchFields(search)

  useEffect(() => {
    if (!target) return
    document.getElementById(`field_${target.id}`)?.scrollIntoView({ block: 'center' }); document.getElementById(target.id)?.focus({ preventScroll: true })
  }, [target])

  function go(id: string, field = '') {
    setCurrent(id); setSearch('')
    if (field) setTarget({ id: `${field}_0` })
    else document.querySelector('.anam')?.scrollIntoView({ block: 'start' })
  }
  const setRows = (id: string, change: (rows: AnswerRow[]) => AnswerRow[]) => setValues(v => ({ ...v, rows: { ...v.rows, [id]: change(v.rows[id] ?? blank[id]) } }))
  const answer = (rowId: string, fieldId: string, patch: Answer) => setRows(current, rows => rows.map(r => r.id === rowId ? { ...r, answers: { ...r.answers, [fieldId]: { ...r.answers[fieldId], ...patch } } } : r))

  const printed = SECTIONS.flatMap(s => (values.rows[s.id] ?? []).flatMap((r, i) => {
    const fields = s.fields.filter(f => isFilled(r.answers[f.id]))
    return fields.length ? [{ key: r.id, title: s.repeats ? `${s.title}: ${s.repeats.toLowerCase()} ${i + 1}` : s.title, items: fields.map(f => ({ ...f, answer: r.answers[f.id] })) }] : []
  }))
  function print() {
    if (!printed.length && !values.notes) { alert('Ainda não há respostas para imprimir.'); return }
    const pending = printed.flatMap(p => p.items.filter(f => f.terms && /\[[^\]\n]+\]/.test(f.answer.text ?? '')).map(f => f.label))
    if (pending.length && !confirm(`Há trechos entre colchetes para completar em: ${pending.join(', ')}. Imprimir assim mesmo?`)) return
    printAs(`Anamnese - ${patientName}`)
  }

  return <><section className="card anam no-print">
    <aside>
      <input type="search" aria-label="Buscar na anamnese" placeholder="Buscar campo ou termo" value={search} onChange={e => setSearch(e.target.value)} />
      {search.trim().length > 1 ? <div className="anam-nav">{found.length ? found.map(({ section: s, field: f, term }) => <button key={f.id} type="button" className="link" onClick={() => go(s.id, f.id)}>{f.label}<small>{term ? `Termo: ${term.term}` : s.title}</small></button>) : <p className="mut">Nenhum campo encontrado.</p>}</div>
        : <><select className="anam-select" aria-label="Seção" value={current} onChange={e => go(e.target.value)}>{GROUPS.map(g => <optgroup key={g} label={g}>{SECTIONS.filter(s => s.group === g).map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</optgroup>)}
          <optgroup label="Mais">{EXTRA.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</optgroup></select>
        <div className="anam-nav anam-list">{GROUPS.map(g => <div key={g}><h3>{g}</h3>{SECTIONS.filter(s => s.group === g).map(s => { const n = countFilled(values, s)
          return <button key={s.id} type="button" className="link" aria-current={s.id === current} onClick={() => go(s.id)}>{s.title}{n > 0 && <span className="anam-count" aria-label={`${n} respostas`}>{n}</span>}</button> })}</div>)}
          <div><h3>Mais</h3>{EXTRA.map(([id, label]) => <button key={id} type="button" className="link" aria-current={id === current} onClick={() => go(id)}>{label}</button>)}</div></div></>}
    </aside>
    <div className="anam-page">
      {section && <><p className="mut anam-kicker">{section.group}</p><h2>{section.title}</h2>
        <p className={URGENT.includes(section.id) ? 'anam-guide urgent' : 'anam-guide'}>{section.guide}</p>
        {rowsOf(section.id).map((row, i, rows) => <div key={row.id}>
          {section.repeats && <div className="row anam-row"><h3>{section.repeats} {i + 1}</h3>{rows.length > 1 && <button type="button" className="link" onClick={() => confirm('Remover este item e as respostas dele?') && setRows(section.id, all => all.filter(r => r.id !== row.id))}>remover</button>}</div>}
          {section.fields.map(f => <AnamnesisField key={f.id} field={f} domId={`${f.id}_${i}`} value={row.answers[f.id]} onChange={patch => answer(row.id, f.id, patch)} />)}</div>)}
        {section.repeats && <button type="button" className="ghost" onClick={() => setRows(section.id, all => [...all, newRow()])}>Adicionar {section.repeats.toLowerCase()}</button>}
        <div className="row anam-steps">{position > 0 ? <button type="button" className="ghost" onClick={() => go(SECTIONS[position - 1].id)}>Anterior</button> : <span />}
          {position < SECTIONS.length - 1 && <button type="button" className="ghost" onClick={() => go(SECTIONS[position + 1].id)}>Próxima: {SECTIONS[position + 1].title}</button>}</div></>}
      {current === NOTES && <><h2>Anotações livres</h2><p className="anam-guide">Espaço para o que não couber nas perguntas. A anamnese escrita antes deste formulário fica aqui.</p>
        <DocEditor initial={initial.notes} onSave={async notes => { if (!await save({ ...values, notes })) throw new Error('not saved') }} /></>}
      {current === HELP && <><h2>Como usar e fontes</h2>{USAGE.map(([title, text]) => <p key={title}><b>{title}.</b> {text}</p>)}
        <h3>Fontes</h3><ul>{REFERENCES.map(r => <li key={r.text}>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.text}</a> : r.text}</li>)}</ul></>}
      {current !== NOTES && <DraftActions status={status} dirty={dirty} onSave={() => save()} onPrint={print} />}
    </div>
  </section>
  <Letterhead profile={profile}><h1>Anamnese e exame do estado mental</h1><p>Paciente: <b>{patientName}</b><br />Impresso em {new Date().toLocaleDateString('pt-BR')}</p>
    {printed.map(p => <section key={p.key}><h2>{p.title}</h2>{p.items.map(f => <div key={f.id} className="letter-item"><b>{f.label}</b>{[f.answer.state, f.answer.source].filter(Boolean).map(x => ` · ${x}`)}<p>{f.answer.text}</p></div>)}</section>)}
    {values.notes && <section><h2>Anotações</h2><div dangerouslySetInnerHTML={{ __html: clean(values.notes) }} /></section>}</Letterhead></>
}
