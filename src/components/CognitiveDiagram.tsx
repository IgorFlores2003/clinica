import { Fragment } from 'react'
import { DIAGRAM_FIELDS as F, situationFields, type Diagram, type DiagramField } from '../lib/cognitiveDiagram'
import { useDraft } from '../lib/useDraft'
import DraftActions from './DraftActions'
import HelpBalloon from './HelpBalloon'
import Logo from './Logo'

const FLOW: DiagramField[][] = [[F.experiences], [F.coreBeliefs], [F.rule, F.attitude, F.assumption], [F.coping, F.copingFunction]]
const SITUATIONS = [1, 2, 3]

export default function CognitiveDiagram({ initial, onSave }: { initial: Diagram; onSave: (diagram: Diagram) => Promise<void> }) {
  const { values, setValues, dirty, status, save } = useDraft(initial, onSave, 'A Conceituação Cognitiva não foi salva. Volte a essa aba e clique em Salvar.')

  const field = ({ id, label, help, example }: DiagramField, type?: 'text' | 'date') => {
    const input = { id, value: values[id] ?? '', 'aria-describedby': `${id}_help`, autoComplete: 'off',
      onChange: (e: { target: { value: string } }) => setValues(v => ({ ...v, [id]: e.target.value })) }
    return <div key={id} className="dcc-field">
      <div className="dcc-head"><label htmlFor={id}>{label}</label>
        <HelpBalloon id={`${id}_help`} label={label} help={help} example={example} /></div>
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
    <DraftActions status={status} dirty={dirty} onSave={() => save()} onPrint={() => window.print()} />
  </section>
}
