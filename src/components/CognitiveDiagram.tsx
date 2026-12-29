import { Fragment, useEffect, useRef, useState } from 'react'
import { DIAGRAM_FIELDS as F, situationFields, type Diagram, type DiagramField } from '../lib/cognitiveDiagram'
import Logo from './Logo'

const FLOW: DiagramField[][] = [[F.experiences], [F.coreBeliefs], [F.rule, F.attitude, F.assumption], [F.coping, F.copingFunction]]
const SITUATIONS = [1, 2, 3]

export default function CognitiveDiagram({ initial, onSave }: { initial: Diagram; onSave: (diagram: Diagram) => Promise<void> }) {
  const [values, setValues] = useState(initial); const [saved, setSaved] = useState(initial)
  const [status, setStatus] = useState<'' | 'saving' | 'saved' | 'error'>(''); const [openHelp, setOpenHelp] = useState('')
  const dirty = values !== saved
  const latest = useRef({ values, dirty, onSave })
  useEffect(() => { latest.current = { values, dirty, onSave } })

  // Trocar de aba no app salva sozinho; fechar a página do navegador pede confirmação.
  useEffect(() => () => {
    const { values, dirty, onSave } = latest.current
    if (dirty) onSave(values).catch(() => alert('A Conceituação Cognitiva não foi salva. Volte a essa aba e clique em Salvar.'))
  }, [])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  useEffect(() => {
    if (!openHelp) return
    const onPointer = (e: PointerEvent) => { if (!(e.target as Element).closest('.dcc-info,.dcc-tip')) setOpenHelp('') }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenHelp('') }
    document.addEventListener('pointerdown', onPointer); document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [openHelp])

  async function save() {
    const snapshot = values
    setStatus('saving')
    try { await onSave(snapshot); setSaved(snapshot); setStatus('saved') } catch { setStatus('error') }
  }

  const field = ({ id, label, help, example }: DiagramField, type?: 'text' | 'date') => {
    const input = { id, value: values[id] ?? '', 'aria-describedby': `${id}_help`, autoComplete: 'off',
      onChange: (e: { target: { value: string } }) => setValues(v => ({ ...v, [id]: e.target.value })) }
    return <div key={id} className="dcc-field">
      <div className="dcc-head"><label htmlFor={id}>{label}</label>
        <button type="button" className="dcc-info" aria-label={`Ajuda sobre ${label}`} aria-expanded={openHelp === id} onClick={() => setOpenHelp(openHelp === id ? '' : id)}>i</button>
        <div id={`${id}_help`} role="tooltip" className={openHelp === id ? 'dcc-tip open' : 'dcc-tip'}><strong>{label}</strong>{help}<em>Exemplo: {example}</em></div></div>
      {type ? <input type={type} {...input} /> : <div className="dcc-grow" data-value={input.value}><textarea rows={1} {...input} /></div>}
    </div>
  }

  return <section className="card dcc">
    <div className="print-only dcc-logo"><Logo variant="name" width={150} /></div>
    <h2>Diagrama de conceituação cognitiva</h2>
    <p className="mut dcc-sub no-print">Passe o mouse no “i” ou toque nele para ver a explicação e um exemplo. Marque com “?” o que ainda é hipótese a verificar.</p>
    <div className="dcc-meta">{field(F.code, 'text')}{field(F.date, 'date')}</div>
    {FLOW.map((row, i) => <Fragment key={row[0].id}>{i > 0 && <i className="dcc-arrow" aria-hidden="true" />}
      <div className={`dcc-row dcc-${row.length}`}>{row.map(f => field(f))}</div></Fragment>)}
    <div className="dcc-fork" aria-hidden="true" />
    <div className="dcc-situations">{SITUATIONS.map(n => <section key={n} className="dcc-situation" aria-label={`Situação ${n}`}>
      <h3>Situação {n}</h3>{situationFields(n).map(f => field(f))}</section>)}</div>
    <i className="dcc-arrow" aria-hidden="true" />
    <div className="dcc-row dcc-1">{field(F.maintenance)}{field(F.basis)}</div>
    <p className="mut dcc-source">Adaptação clínica de J. S. Beck, Terapia cognitivo-comportamental, 3ª ed., Artmed, 2022, cap. 3 e Apêndice B.</p>
    <div className="row dcc-actions no-print"><button type="button" disabled={status === 'saving'} onClick={save}>{status === 'saving' ? 'Salvando…' : 'Salvar'}</button>
      <button type="button" className="ghost" onClick={() => window.print()}>Imprimir / PDF</button>
      {status === 'error' ? <span className="err" role="alert">Não foi possível salvar. Tente de novo.</span>
        : <span className="mut" role="status">{dirty ? 'Alterações não salvas' : status === 'saved' && 'Salvo (criptografado)'}</span>}</div>
  </section>
}
