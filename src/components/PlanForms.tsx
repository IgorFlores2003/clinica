import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { format } from 'date-fns'
import { actionProblem, brDate, planProblem, PLAN_STATUS, PRIORITIES, RESULTS, returnProblem, type ActionReturn, type Goal, type PlanAction, type TreatmentPlan } from '../lib/treatmentPlan'
import Modal from './Modal'

const today = () => format(new Date(), 'yyyy-MM-dd')
const latestOf = (a: string, b: string) => a > b ? a : b
const newGoal = (): Goal => ({ id: crypto.randomUUID(), text: '', strategy: '', priority: 1 })
interface FormProps<T> { onSave: (item: T) => Promise<boolean>; onDelete?: () => Promise<boolean>; onClose: () => void }

function FormModal({ title, changed, problem, deleteLabel, children, onSave, onDelete, onClose }: {
  title: string; changed: boolean; problem: () => string; deleteLabel?: string; children: ReactNode; onSave: () => Promise<boolean>; onDelete?: () => Promise<boolean>; onClose: () => void }) {
  const [error, setError] = useState(''); const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!changed) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])
  async function run(task: () => Promise<boolean>) {
    setSaving(true); setError('')
    if (await task()) return onClose()
    setSaving(false); setError('Não foi possível salvar. O que você escreveu continua aqui; tente de novo.')
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    const found = problem()
    if (found) setError(found); else run(onSave)
  }
  const close = () => { if (!saving && (!changed || confirm('Fechar sem salvar o que você escreveu?'))) onClose() }
  return <Modal title={title} error={error} onClose={close}><form onSubmit={submit}>{children}
    <div className="row plan-form-end"><button disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button><button type="button" className="ghost" onClick={close}>Cancelar</button>
      {onDelete && <button type="button" className="link danger" disabled={saving} onClick={() => confirm(deleteLabel) && run(onDelete)}>Excluir</button>}</div></form></Modal>
}

export function PlanForm({ plan, onSave, onDelete, onClose }: FormProps<TreatmentPlan> & { plan?: TreatmentPlan }) {
  const [initial] = useState<TreatmentPlan>(() => plan ?? { id: crypto.randomUUID(), title: '', status: 0, start: today(), review: '', now: '', target: '', goals: [newGoal()], actions: [] })
  const [draft, setDraft] = useState(initial)
  const set = (patch: Partial<TreatmentPlan>) => setDraft(d => ({ ...d, ...patch }))
  const setGoal = (id: string, patch: Partial<Goal>) => setDraft(d => ({ ...d, goals: d.goals.map(g => g.id === id ? { ...g, ...patch } : g) }))
  const used = (id: string) => draft.actions.some(a => a.goalId === id)
  const ready = (): TreatmentPlan => ({ ...draft, title: draft.title.trim(), now: draft.now.trim(), target: draft.target.trim(),
    goals: draft.goals.map(g => ({ ...g, text: g.text.trim(), strategy: g.strategy.trim() })).filter(g => g.text || g.strategy || used(g.id)) })
  return <FormModal title={plan ? 'Editar plano de tratamento' : 'Novo plano de tratamento'} changed={draft !== initial} problem={() => planProblem(ready())} onSave={() => onSave(ready())} onClose={onClose}
    onDelete={onDelete} deleteLabel={`Excluir o plano "${initial.title}" com todas as ações e retornos? Não dá para desfazer.`}>
    <label htmlFor="plan-title">Nome do plano</label><input id="plan-title" required maxLength={105} placeholder="Ex.: Participação em reuniões" value={draft.title} onChange={e => set({ title: e.target.value })} />
    <div className="grid">
      <div><label htmlFor="plan-status">Situação do plano</label><select id="plan-status" value={draft.status} onChange={e => set({ status: +e.target.value })}>{PLAN_STATUS.map((s, i) => <option key={s} value={i}>{s}</option>)}</select></div>
      <div><label htmlFor="plan-start">Início</label><input id="plan-start" type="date" required value={draft.start} onChange={e => set({ start: e.target.value })} /></div>
      <div><label htmlFor="plan-review">Revisão (opcional)</label><input id="plan-review" type="date" value={draft.review} onChange={e => set({ review: e.target.value })} /></div></div>
    <label htmlFor="plan-now">Situação atual</label><textarea id="plan-now" rows={3} placeholder="O que está acontecendo hoje?" value={draft.now} onChange={e => set({ now: e.target.value })} />
    <label htmlFor="plan-target">Onde queremos chegar</label><textarea id="plan-target" rows={3} placeholder="Que mudança queremos observar?" value={draft.target} onChange={e => set({ target: e.target.value })} />
    <h3>Objetivos e estratégias</h3>
    {draft.goals.map((g, i) => <fieldset key={g.id} className="plan-goal-form"><legend>Objetivo {i + 1}</legend>
      <label htmlFor={`goal-${g.id}`}>O que alcançar</label><input id={`goal-${g.id}`} maxLength={300} placeholder="Descreva um objetivo específico" value={g.text} onChange={e => setGoal(g.id, { text: e.target.value })} />
      <label htmlFor={`strategy-${g.id}`}>Estratégia</label><textarea id={`strategy-${g.id}`} rows={2} placeholder="Como trabalhar esse objetivo?" value={g.strategy} onChange={e => setGoal(g.id, { strategy: e.target.value })} />
      <div className="row"><label htmlFor={`priority-${g.id}`}>Prioridade</label><select id={`priority-${g.id}`} className="auto" value={g.priority} onChange={e => setGoal(g.id, { priority: +e.target.value })}>{PRIORITIES.map((p, n) => <option key={p} value={n}>{p}</option>)}</select>
        {used(g.id) ? <span className="mut hint">Tem ações ligadas a ele</span> : <button type="button" className="link" onClick={() => set({ goals: draft.goals.filter(x => x.id !== g.id) })}>remover objetivo</button>}</div></fieldset>)}
    <button type="button" className="ghost" onClick={() => set({ goals: [...draft.goals, newGoal()] })}>Adicionar objetivo</button>
  </FormModal>
}

export function ActionForm({ plan, action, onSave, onDelete, onClose }: FormProps<PlanAction> & { plan: TreatmentPlan; action?: PlanAction }) {
  const [initial] = useState<PlanAction>(() => action ?? { id: crypto.randomUUID(), goalId: '', title: '', details: '', date: latestOf(today(), plan.start), due: '', returns: [] })
  const [draft, setDraft] = useState(initial)
  const set = (patch: Partial<PlanAction>) => setDraft(d => ({ ...d, ...patch }))
  const ready = () => ({ ...draft, title: draft.title.trim(), details: draft.details.trim() })
  return <FormModal title={action ? 'Editar ação' : 'Nova ação'} changed={draft !== initial} problem={() => actionProblem(ready(), plan)} onSave={() => onSave(ready())} onClose={onClose}
    onDelete={onDelete} deleteLabel={`Excluir a ação "${initial.title}" e os retornos dela? Não dá para desfazer.`}>
    <p className="mut">Plano: {plan.title}</p>
    <label htmlFor="action-title">Ação combinada</label><input id="action-title" required maxLength={180} placeholder="Ex.: Fazer uma pergunta em uma reunião" value={draft.title} onChange={e => set({ title: e.target.value })} />
    <label htmlFor="action-goal">Objetivo relacionado</label><select id="action-goal" value={draft.goalId} onChange={e => set({ goalId: e.target.value })}><option value="">Plano como um todo</option>{plan.goals.map((g, i) => <option key={g.id} value={g.id}>{i + 1}. {g.text}</option>)}</select>
    <label htmlFor="action-details">Como e com que frequência?</label><textarea id="action-details" rows={3} placeholder="Descreva o que foi combinado na sessão" value={draft.details} onChange={e => set({ details: e.target.value })} />
    <div className="grid"><div><label htmlFor="action-date">Data do combinado</label><input id="action-date" type="date" required value={draft.date} onChange={e => set({ date: e.target.value })} /></div>
      <div><label htmlFor="action-due">Prazo (opcional)</label><input id="action-due" type="date" value={draft.due} onChange={e => set({ due: e.target.value })} /></div></div>
  </FormModal>
}

export function ReturnForm({ action, entry, onSave, onDelete, onClose }: FormProps<ActionReturn> & { action: PlanAction; entry?: ActionReturn }) {
  const [initial] = useState(() => entry ?? { id: crypto.randomUUID(), date: latestOf(today(), action.date), result: null, notes: '', next: '', createdAt: Date.now() })
  const [draft, setDraft] = useState<Omit<ActionReturn, 'result'> & { result: number | null }>(initial)
  const set = (patch: Partial<ActionReturn>) => setDraft(d => ({ ...d, ...patch }))
  const ready = () => ({ ...draft, result: draft.result!, notes: draft.notes.trim() })
  return <FormModal title={entry ? 'Editar retorno' : 'Registrar retorno'} changed={draft !== initial} problem={() => returnProblem(ready(), action)} onSave={() => onSave(ready())} onClose={onClose}
    onDelete={onDelete} deleteLabel={`Excluir o retorno de ${brDate(initial.date)}? Não dá para desfazer.`}>
    <p><b>{action.title}</b><br /><span className="mut">Combinada em {brDate(action.date)}{action.details && ` · ${action.details}`}</span></p>
    <div className="grid"><div><label htmlFor="return-date">Data do retorno</label><input id="return-date" type="date" required value={draft.date} onChange={e => set({ date: e.target.value })} /></div>
      <div><label htmlFor="return-result">Como foi?</label><select id="return-result" required value={draft.result ?? ''} onChange={e => set({ result: +e.target.value })}><option value="" disabled>Selecione…</option>{RESULTS.map((r, i) => <option key={r.label} value={i}>{r.label}</option>)}</select></div></div>
    <label htmlFor="return-notes">Observações</label><textarea id="return-notes" rows={4} placeholder="O que foi relatado? O que facilitou ou dificultou? Quais ajustes foram combinados?" value={draft.notes} onChange={e => set({ notes: e.target.value })} />
    <label htmlFor="return-next">Próxima revisão da ação (opcional)</label><input id="return-next" type="date" value={draft.next} onChange={e => set({ next: e.target.value })} />
    <p className="mut hint">Cada retorno fica no histórico. O de data mais recente define a situação da ação.</p>
  </FormModal>
}
