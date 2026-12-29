import { useState } from 'react'
import type { AnamnesisField as Field, Answer } from '../lib/anamnesis'
import HelpBalloon from './HelpBalloon'

export default function AnamnesisField({ field, domId, value = {}, onChange }: { field: Field; domId: string; value?: Answer; onChange: (patch: Answer) => void }) {
  const [picked, setPicked] = useState(''); const [undo, setUndo] = useState<{ before: string; after: string } | null>(null)
  const text = value.text ?? ''; const term = field.terms?.find(t => t.term === picked)
  function insert(added: string) {
    if (text.split('\n').includes(added)) return
    const after = text + (text && !text.endsWith('\n') ? '\n' : '') + added
    onChange({ text: after }); setUndo({ before: text, after })
  }
  return <div className="dcc-field anam-field" id={`field_${domId}`}>
    <div className="dcc-head"><label htmlFor={domId}>{field.label}</label><HelpBalloon id={`${domId}_help`} label={field.label} help={field.help} example={field.example} />
      <span className="mut anam-use">{field.use}</span></div>
    <p className="anam-ask" id={`${domId}_ask`}>{field.ask}</p>
    {field.states && <div className="row anam-options">
      <select aria-label={`Estado da avaliação de ${field.label}`} value={value.state ?? ''} onChange={e => onChange({ state: e.target.value })}><option value="">Estado da avaliação</option>{field.states.map(s => <option key={s}>{s}</option>)}</select>
      <select aria-label={`Fonte de ${field.label}`} value={value.source ?? ''} onChange={e => onChange({ source: e.target.value })}><option value="">Fonte</option>{field.sources?.map(s => <option key={s}>{s}</option>)}</select></div>}
    {field.terms && <details className="more anam-terms"><summary>Termos e exemplos ({field.terms.length})</summary>
      <div className="row">{field.terms.map(t => <button key={t.term} type="button" className={t.term === picked ? 'chip' : 'chip ghost'} aria-pressed={t.term === picked} onClick={() => setPicked(t.term)}>{t.term}</button>)}</div>
      {term && <div className="anam-term"><b>{term.term}</b><p>{term.definition}</p><p className="mut">“{term.example}”</p>
        <div className="row"><button type="button" className="ghost" onClick={() => insert(term.term)}>Inserir termo</button><button type="button" onClick={() => insert(term.example)}>Inserir frase</button></div>
        <p className="mut hint">Use só o que se aplica ao encontro e ajuste a redação.</p></div>}</details>}
    <div className="dcc-grow" data-value={text}><textarea id={domId} rows={2} autoComplete="off" aria-describedby={`${domId}_ask ${domId}_help`} value={text} onChange={e => onChange({ text: e.target.value })} /></div>
    {undo?.after === text && <p className="mut hint" role="status">Acrescentado ao registro. <button type="button" className="link" onClick={() => { onChange({ text: undo.before }); setUndo(null) }}>Desfazer</button></p>}
  </div>
}
