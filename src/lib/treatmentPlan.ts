export interface Goal { id: string; text: string; strategy: string; priority: number }
export interface ActionReturn { id: string; date: string; result: number; notes: string; next: string; createdAt: number }
export interface PlanAction { id: string; goalId: string; title: string; details: string; date: string; due: string; returns: ActionReturn[] }
export interface TreatmentPlan {
  id: string; title: string; status: number; start: string; review: string; now: string; target: string; goals: Goal[]; actions: PlanAction[] }

export const PLAN_STATUS = ['Em andamento', 'Pausado', 'Concluído']
export const DONE = 2
export const PRIORITIES = ['Alta', 'Média', 'Baixa']
export const RESULTS = [
  { label: 'Realizada', plural: 'Realizadas', color: '#5b7d6a' }, { label: 'Parcial', plural: 'Parciais', color: '#d3a551' },
  { label: 'Não realizada', plural: 'Não realizadas', color: '#c07a63' }, { label: 'Sem avaliação', plural: 'Sem avaliação', color: '#b9b1a4' }]
const NOT_RATED = 3

export function parsePlans(content: string): TreatmentPlan[] | null {
  if (!content) return []
  try { const data = JSON.parse(content); return Array.isArray(data.plans) ? data.plans : null } catch { return null }
}

const newestFirst = (a: ActionReturn, b: ActionReturn) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
export const sortedReturns = (action: PlanAction) => [...action.returns].sort(newestFirst)
export const latestReturn = (action: PlanAction): ActionReturn | undefined => sortedReturns(action)[0]
export const history = (plan: TreatmentPlan) => plan.actions.flatMap(action => action.returns.map(entry => ({ action, entry }))).sort((a, b) => newestFirst(a.entry, b.entry))

/** Vale o último retorno de cada ação; as que não foram avaliadas ficam fora do percentual. */
export function adherence(plan: TreatmentPlan) {
  const counts = RESULTS.map(() => 0)
  plan.actions.forEach(a => { counts[latestReturn(a)?.result ?? NOT_RATED]++ })
  const rated = plan.actions.length - counts[NOT_RATED]
  return { counts, rated, percent: rated ? Math.round(counts[0] / rated * 100) : null }
}

export const goalNumber = (plan: TreatmentPlan, goalId: string) => plan.goals.findIndex(g => g.id === goalId) + 1
export const brDate = (date: string) => date.split('-').reverse().join('/')
export const replaceById = <T extends { id: string }>(list: T[], item: T) => list.some(x => x.id === item.id) ? list.map(x => x.id === item.id ? item : x) : [item, ...list]

export function duplicatePlan(plan: TreatmentPlan, start: string): TreatmentPlan {
  return { ...plan, id: crypto.randomUUID(), title: `Cópia de ${plan.title}`, status: 0, start, review: '', actions: [], goals: plan.goals.map(g => ({ ...g, id: crypto.randomUUID() })) }
}

export function planProblem(p: TreatmentPlan) {
  if (!p.title) return 'Dê um nome ao plano.'
  if (p.review && p.review < p.start) return 'A revisão não pode vir antes do início.'
  if (p.actions.some(a => a.date < p.start)) return 'Há ações combinadas antes dessa data de início. Confira as datas.'
  if (p.goals.some(g => !g.text)) return 'Escreva o objetivo ou remova o que está em branco.'
  return ''
}
export function actionProblem(a: PlanAction, plan: TreatmentPlan) {
  if (!a.title) return 'Escreva a ação combinada.'
  if (a.date < plan.start) return `O combinado não pode vir antes do início do plano (${brDate(plan.start)}).`
  if (a.due && a.due < a.date) return 'O prazo não pode vir antes do combinado.'
  if (a.returns.some(r => r.date < a.date)) return 'Há retornos anteriores à data do combinado. Confira as datas.'
  return ''
}
export function returnProblem(r: ActionReturn, action: PlanAction) {
  if (r.date < action.date) return `O retorno não pode vir antes do combinado (${brDate(action.date)}).`
  if (r.next && r.next < r.date) return 'A próxima revisão não pode vir antes do retorno.'
  return ''
}
