import { useState } from 'react'
import { format } from 'date-fns'
import { adherence, brDate, DONE, duplicatePlan, goalNumber, history, latestReturn, PLAN_STATUS, PRIORITIES, replaceById, RESULTS, sortedReturns, type ActionReturn, type PlanAction, type TreatmentPlan } from '../lib/treatmentPlan'
import { printAs } from '../lib/printAs'
import { showToast } from '../lib/toast'
import { useProfile } from '../lib/useProfile'
import Letterhead from './Letterhead'
import { ActionForm, PlanForm, ReturnForm } from './PlanForms'

type Editing = { type: 'plan'; plan?: TreatmentPlan } | { type: 'action'; action?: PlanAction } | { type: 'return'; action: PlanAction; entry?: ActionReturn }
const NO_FILTER = { action: '', from: '', to: '' }

const ResultTag = ({ entry }: { entry?: ActionReturn }) => <span className="plan-tag"><span className="dot" style={{ background: entry ? RESULTS[entry.result].color : '#d8d0c3' }} />{entry ? RESULTS[entry.result].label : 'Aguardando retorno'}</span>

function Adherence({ plan }: { plan: TreatmentPlan }) {
  const { counts, rated, percent } = adherence(plan)
  const until = (i: number) => counts.slice(0, i).reduce((sum, n) => sum + n, 0) / rated * 100
  const slices = counts.slice(0, 3).map((_, i) => `${RESULTS[i].color} ${until(i)}% ${until(i + 1)}%`)
  return <section className="card"><h3 className="card-title">Adesão às ações</h3>
    <div className="plan-chart"><div className="plan-ring" style={{ background: rated ? `conic-gradient(${slices.join(',')})` : 'var(--line)' }}><div><b>{percent === null ? '—' : `${percent}%`}</b><small>realizadas</small></div></div>
      <ul>{counts.map((n, i) => <li key={RESULTS[i].label}><span className="dot" style={{ background: RESULTS[i].color }} />{RESULTS[i].plural}<b>{n}</b></li>)}</ul></div>
    <details className="more"><summary>Como é calculada</summary><p className="mut hint">Vale o último retorno de cada ação. O percentual é o de ações realizadas por inteiro entre as avaliadas; as parciais contam como avaliadas, e as sem avaliação ficam de fora. Ele descreve as ações combinadas, não o progresso terapêutico.</p></details></section>
}

function ReturnItem({ entry, title, onEdit }: { entry: ActionReturn; title?: string; onEdit: () => void }) {
  return <div className="plan-return"><div className="row"><b>{brDate(entry.date)}</b><ResultTag entry={entry} />{title && <span className="mut">{title}</span>}<button className="link" onClick={onEdit}>editar</button></div>
    {entry.notes && <p>{entry.notes}</p>}{entry.next && <p className="mut hint">Próxima revisão: {brDate(entry.next)}</p>}</div>
}

function ActionItem({ plan, action, onEdit, onReturn }: { plan: TreatmentPlan; action: PlanAction; onEdit: () => void; onReturn: (entry?: ActionReturn) => void }) {
  const last = latestReturn(action); const goal = goalNumber(plan, action.goalId)
  return <article className="plan-action"><details><summary><span><b>{action.title}</b>
    <span className="mut hint">{[goal && `Objetivo ${goal}`, `Combinada em ${brDate(action.date)}`, last?.next ? `Revisão em ${brDate(last.next)}` : action.due && `Prazo ${brDate(action.due)}`].filter(Boolean).join(' · ')}</span></span><ResultTag entry={last} /></summary>
    <div className="plan-action-body">{goal > 0 && <p><b>Objetivo {goal}:</b> {plan.goals[goal - 1].text}</p>}{action.details && <p><b>Combinado:</b> {action.details}</p>}{last?.next && action.due && <p><b>Prazo inicial:</b> {brDate(action.due)}</p>}
      {sortedReturns(action).map(r => <ReturnItem key={r.id} entry={r} onEdit={() => onReturn(r)} />)}<button className="ghost" onClick={onEdit}>Editar ação</button></div></details>
    <button className="ghost" onClick={() => onReturn()}>Registrar retorno</button></article>
}

function History({ plan, onEdit }: { plan: TreatmentPlan; onEdit: (action: PlanAction, entry: ActionReturn) => void }) {
  const [filter, setFilter] = useState(NO_FILTER)
  const shown = history(plan).filter(({ action, entry }) => (!filter.action || action.id === filter.action) && (!filter.from || entry.date >= filter.from) && (!filter.to || entry.date <= filter.to))
  return <><div className="grid"><div><label htmlFor="history-action">Ação</label><select id="history-action" value={filter.action} onChange={e => setFilter({ ...filter, action: e.target.value })}><option value="">Todas</option>{plan.actions.map(a => <option key={a.id} value={a.id}>{a.title}</option>)}</select></div>
    <div><label htmlFor="history-from">De</label><input id="history-from" type="date" value={filter.from} onChange={e => setFilter({ ...filter, from: e.target.value })} /></div>
    <div><label htmlFor="history-to">Até</label><input id="history-to" type="date" value={filter.to} onChange={e => setFilter({ ...filter, to: e.target.value })} /></div></div>
    {filter !== NO_FILTER && <button className="link" onClick={() => setFilter(NO_FILTER)}>limpar filtro</button>}
    {shown.length ? shown.map(({ action, entry }) => <ReturnItem key={entry.id} entry={entry} title={action.title} onEdit={() => onEdit(action, entry)} />) : <p className="mut">Nenhum retorno encontrado.</p>}</>
}

function PrintedPlan({ plan, patientName }: { plan: TreatmentPlan; patientName: string }) {
  const { profile } = useProfile(); const { counts, rated } = adherence(plan)
  return <Letterhead profile={profile}><h1>Plano de tratamento</h1>
    <p>Paciente: <b>{patientName}</b><br />Plano: <b>{plan.title}</b> · {PLAN_STATUS[plan.status]}<br />Início em {brDate(plan.start)}{plan.review && ` · Revisão em ${brDate(plan.review)}`}<br />Impresso em {new Date().toLocaleDateString('pt-BR')}</p>
    {plan.now && <section><h2>Situação atual</h2><div className="letter-item"><p>{plan.now}</p></div></section>}
    {plan.target && <section><h2>Onde queremos chegar</h2><div className="letter-item"><p>{plan.target}</p></div></section>}
    {plan.goals.length > 0 && <section><h2>Objetivos e estratégias</h2>{plan.goals.map((g, i) => <div key={g.id} className="letter-item"><b>{i + 1}. {g.text}</b> · Prioridade {PRIORITIES[g.priority].toLowerCase()}{g.strategy && <p>Estratégia: {g.strategy}</p>}</div>)}</section>}
    {plan.actions.length > 0 && <section><h2>Planos de ação</h2>{rated > 0 && <p>{counts[0]} de {rated} {rated === 1 ? 'ação avaliada' : 'ações avaliadas'} com realização completa.</p>}
      {plan.actions.map(a => { const goal = goalNumber(plan, a.goalId); return <div key={a.id}><div className="letter-item"><b>{a.title}</b><p>{[goal && `Objetivo ${goal}`, `Combinada em ${brDate(a.date)}`, a.due && `Prazo ${brDate(a.due)}`].filter(Boolean).join(' · ')}</p>{a.details && <p>{a.details}</p>}</div>
        {sortedReturns(a).map(r => <div key={r.id} className="letter-item letter-sub"><b>{brDate(r.date)}</b> · {RESULTS[r.result].label}{r.next && ` · Próxima revisão ${brDate(r.next)}`}{r.notes && <p>{r.notes}</p>}</div>)}</div> })}</section>}</Letterhead>
}

export default function TreatmentPlans({ patientName, plans, onSave }: { patientName: string; plans: TreatmentPlan[]; onSave: (plans: TreatmentPlan[]) => Promise<void> }) {
  const [selected, setSelected] = useState(''); const [tab, setTab] = useState<'actions' | 'history'>('actions'); const [editing, setEditing] = useState<Editing | null>(null); const [busy, setBusy] = useState(false)
  const plan = plans.find(p => p.id === selected) ?? plans[0]

  async function store(next: TreatmentPlan[], done = 'Salvo') {
    setBusy(true)
    try { await onSave(next); showToast(done); return true } catch { showToast('Não foi possível salvar. Tente de novo.', true); return false } finally { setBusy(false) }
  }
  const storePlan = (p: TreatmentPlan, done?: string) => store(replaceById(plans, p), done)
  const storeAction = (a: PlanAction) => storePlan({ ...plan, actions: replaceById(plan.actions, a) })
  const addPlan = async (p: TreatmentPlan, done?: string) => { const ok = await storePlan(p, done); if (ok) setSelected(p.id); return ok }
  const close = () => setEditing(null)
  const editReturn = (action: PlanAction, entry?: ActionReturn) => setEditing({ type: 'return', action, entry })

  return <><div className="no-print">
    <div className="row plan-top"><h2>Plano de tratamento</h2>{plan && <button className="ghost" onClick={() => printAs(`Plano de tratamento - ${patientName}`)}>Imprimir / PDF</button>}<button onClick={() => setEditing({ type: 'plan' })}>Novo plano</button></div>
    {!plan ? <section className="card"><h3 className="card-title">Crie o primeiro plano</h3><p className="mut">Organize objetivos, metas e as ações combinadas para alcançá-los. Tudo fica criptografado.</p></section>
      : <div className="plan-layout"><aside><section className="card plan-list"><h3 className="card-title">Planos</h3>{plans.map(p => <button key={p.id} className="link" aria-current={p.id === plan.id} onClick={() => setSelected(p.id)}><b>{p.title}</b><small>{PLAN_STATUS[p.status]} · {p.actions.length} {p.actions.length === 1 ? 'ação' : 'ações'}</small></button>)}</section><Adherence plan={plan} /></aside>
        <div key={plan.id}><section className="card"><div className="row plan-top"><h2>{plan.title}</h2><button className="ghost" onClick={() => setEditing({ type: 'plan', plan })}>Editar plano</button></div>
          <p className="mut">{PLAN_STATUS[plan.status]} · Início em {brDate(plan.start)}{plan.review && ` · Revisão em ${brDate(plan.review)}`}</p>
          <div className="grid plan-about"><div><h3>Situação atual</h3><p>{plan.now || <span className="mut">Ainda não descrita.</span>}</p></div><div><h3>Onde queremos chegar</h3><p>{plan.target || <span className="mut">Ainda não definido.</span>}</p></div></div>
          <h3>Objetivos e estratégias</h3>{plan.goals.length ? <ol className="plan-goals">{plan.goals.map(g => <li key={g.id}><b>{g.text}</b> <span className="badge">Prioridade {PRIORITIES[g.priority].toLowerCase()}</span>{g.strategy && <p><b>Estratégia:</b> {g.strategy}</p>}</li>)}</ol> : <p className="mut">Edite o plano para definir os objetivos.</p>}
          <div className="row"><button className="link" disabled={busy} onClick={() => storePlan({ ...plan, status: plan.status === DONE ? 0 : DONE }, plan.status === DONE ? 'Plano reaberto' : 'Plano concluído')}>{plan.status === DONE ? 'Reabrir plano' : 'Concluir plano'}</button>
            <button className="link" disabled={busy} onClick={() => addPlan(duplicatePlan(plan, format(new Date(), 'yyyy-MM-dd')), 'Plano duplicado')}>Duplicar sem as ações</button></div></section>
        <section className="card"><div className="row plan-top"><div className="row" role="group" aria-label="Ver"><button className={tab === 'actions' ? '' : 'ghost'} aria-pressed={tab === 'actions'} onClick={() => setTab('actions')}>Planos de ação ({plan.actions.length})</button>
          <button className={tab === 'history' ? '' : 'ghost'} aria-pressed={tab === 'history'} onClick={() => setTab('history')}>Histórico ({history(plan).length})</button></div><button className="ghost" onClick={() => setEditing({ type: 'action' })}>Nova ação</button></div>
          {tab === 'history' ? <History plan={plan} onEdit={editReturn} />
            : plan.actions.length ? plan.actions.map(a => <ActionItem key={a.id} plan={plan} action={a} onEdit={() => setEditing({ type: 'action', action: a })} onReturn={r => editReturn(a, r)} />)
            : <p className="mut">Adicione o que foi combinado para praticar até a próxima sessão.</p>}</section></div></div>}
  </div>
  {editing?.type === 'plan' && <PlanForm plan={editing.plan} onClose={close} onSave={p => editing.plan ? storePlan(p) : addPlan(p, 'Plano criado')}
    onDelete={editing.plan && (() => store(plans.filter(p => p.id !== editing.plan!.id), 'Plano excluído'))} />}
  {editing?.type === 'action' && <ActionForm plan={plan} action={editing.action} onClose={close} onSave={storeAction}
    onDelete={editing.action && (() => storePlan({ ...plan, actions: plan.actions.filter(a => a.id !== editing.action!.id) }, 'Ação excluída'))} />}
  {editing?.type === 'return' && <ReturnForm action={editing.action} entry={editing.entry} onClose={close} onSave={r => storeAction({ ...editing.action, returns: replaceById(editing.action.returns, r) })}
    onDelete={editing.entry && (() => storePlan({ ...plan, actions: replaceById(plan.actions, { ...editing.action, returns: editing.action.returns.filter(r => r.id !== editing.entry!.id) }) }, 'Retorno excluído'))} />}
  {plan && <PrintedPlan plan={plan} patientName={patientName} />}</>
}
