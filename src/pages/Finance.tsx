import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, startOfMonth, endOfMonth, getDaysInMonth } from 'date-fns'
import { supabase } from '../lib/supabase'
import { brl, type Appointment, type Expense } from '../lib/types'

type Exp = Expense & { parent_id: string | null }
const emptyExp = { description: '', amount: '', due_date: '', recurring: 'none' }

export default function Finance() {
  const qc = useQueryClient()
  const [month, setMonth] = useState(format(new Date(), 'yyyy-MM'))
  const from = startOfMonth(new Date(month + '-01T12:00')); const to = endOfMonth(from)
  const mStart = format(from, 'yyyy-MM-dd'), mEnd = format(to, 'yyyy-MM-dd')
  const [err, setErr] = useState(''); const onError = (e: unknown) => setErr((e as Error).message)
  const inv = (k: string) => () => qc.invalidateQueries({ queryKey: [k] })

  const appts = useQuery({ queryKey: ['fin', month], queryFn: async () => {
    const { data, error } = await supabase.from('appointments').select('*, patients(full_name)')
      .in('status', ['confirmed', 'no_show']).gte('start_at', from.toISOString()).lte('start_at', to.toISOString()).order('start_at')
    if (error) throw error; return data as Appointment[] } })

  const exps = useQuery({ queryKey: ['exp', month], queryFn: async () => {
    // Gera as cópias do mês das despesas recorrentes (modelo = recurring ≠ none)
    const { data: tpl } = await supabase.from('expenses').select('*').neq('recurring', 'none').lt('due_date', mStart)
    const { data: have } = await supabase.from('expenses').select('parent_id').not('parent_id', 'is', null).gte('due_date', mStart).lte('due_date', mEnd)
    const made = new Set((have ?? []).map(h => h.parent_id))
    const rows = (tpl ?? []).filter(t => !made.has(t.id) && (t.recurring === 'monthly' || new Date(t.due_date + 'T12:00').getMonth() === from.getMonth()))
      .map(t => ({ description: t.description, amount: t.amount, recurring: 'none', parent_id: t.id, paid: false,
        due_date: format(new Date(from.getFullYear(), from.getMonth(), Math.min(+t.due_date.slice(8), getDaysInMonth(from))), 'yyyy-MM-dd') }))
    if (rows.length) await supabase.from('expenses').insert(rows)
    const { data, error } = await supabase.from('expenses').select('*').gte('due_date', mStart).lte('due_date', mEnd).order('due_date')
    if (error) throw error; return data as Exp[] } })

  const byPatient = useMemo(() => {
    const m = new Map<string, { id: string; name: string; sessions: number; faltas: number; total: number; open: number }>()
    for (const a of appts.data ?? []) {
      const id = a.patient_id!; const r = m.get(id) ?? { id, name: a.patients?.full_name ?? '', sessions: 0, faltas: 0, total: 0, open: 0 }
      if (a.status === 'no_show') r.faltas++; else r.sessions++
      r.total += a.price ?? 0; if (!a.paid) r.open += a.price ?? 0; m.set(id, r)
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [appts.data])
  const income = byPatient.reduce((s, r) => s + r.total, 0)
  const received = (appts.data ?? []).filter(a => a.paid).reduce((s, a) => s + (a.price ?? 0), 0)
  const spent = (exps.data ?? []).reduce((s, e) => s + e.amount, 0)

  const setPaid = useMutation({ mutationFn: async (v: { ids: string[]; paid: boolean }) => {
    const { error } = await supabase.from('appointments').update({ paid: v.paid }).in('id', v.ids); if (error) throw error }, onSuccess: inv('fin'), onError })
  const updExp = useMutation({ mutationFn: async (v: { id: string; patch: Partial<Exp> }) => {
    const { error } = await supabase.from('expenses').update(v.patch).eq('id', v.id); if (error) throw error }, onSuccess: inv('exp'), onError })
  const delExp = useMutation({ meta: { done: 'Despesa excluída' }, mutationFn: async (id: string) => {
    const { error } = await supabase.from('expenses').delete().eq('id', id); if (error) throw error }, onSuccess: inv('exp'), onError })

  const [ex, setEx] = useState(emptyExp)
  const addExp = useMutation({ mutationFn: async () => {
    const { error } = await supabase.from('expenses').insert({ ...ex, amount: Number(ex.amount) }); if (error) throw error },
    onSuccess: () => { inv('exp')(); setEx(emptyExp) }, onError })
  const submit = (e: FormEvent) => { e.preventDefault(); addExp.mutate() }
  const edit = (e: Exp) => {
    const desc = prompt('Descrição', e.description); if (desc === null) return
    const val = prompt('Valor (R$)', String(e.amount)); if (val === null) return
    const n = Number(val.replace(',', '.')); if (Number.isNaN(n)) return setErr('Valor inválido.')
    updExp.mutate({ id: e.id, patch: { description: desc, amount: n } })
  }

  return (<>
    <div className="row"><h1 style={{ flex: 1 }}>Financeiro</h1><input type="month" style={{ width: 'auto' }} value={month} onChange={e => setMonth(e.target.value)} /></div>
    {err && <p className="err">{err}</p>}
    <div className="grid">
      <div className="card kpi"><span className="mut">Total do mês</span><h2>{brl(income)}</h2></div>
      <div className="card kpi"><span className="mut">Já recebido</span><h2>{brl(received)}</h2></div>
      <div className="card kpi"><span className="mut">Despesas</span><h2>{brl(spent)}</h2></div>
      <div className="card kpi"><span className="mut">Saldo previsto</span><h2>{brl(income - spent)}</h2></div></div>

    <div className="card"><h3>A cobrar por paciente</h3><table><thead><tr><th>Paciente</th><th>Sessões</th><th>Faltas</th><th>Total</th><th>Em aberto</th><th></th></tr></thead>
      <tbody>{byPatient.map(r => { const ids = (appts.data ?? []).filter(a => a.patient_id === r.id).map(a => a.id)
        return <tr key={r.id}><td>{r.name}</td><td>{r.sessions}</td><td>{r.faltas}</td><td>{brl(r.total)}</td><td>{brl(r.open)}</td>
          <td>{r.open > 0 ? <button className="ghost" onClick={() => setPaid.mutate({ ids, paid: true })}>Marcar mês pago</button> : <span className="badge">pago ✓</span>}</td></tr> })}</tbody></table>
      {!byPatient.length && <p className="mut">Nenhuma sessão realizada ou falta neste mês. Marque as sessões como realizadas na Agenda.</p>}</div>

    <div className="card"><h3>Sessões do mês</h3><table><tbody>{appts.data?.map(a => <tr key={a.id}>
      <td>{new Date(a.start_at).toLocaleDateString('pt-BR')}</td><td>{a.patients?.full_name}</td>
      <td>{a.status === 'no_show' ? 'Falta (cobrada)' : 'Realizada'}</td><td>{brl(a.price ?? 0)}</td>
      <td><label className="row" style={{ margin: 0 }}><input type="checkbox" style={{ width: 'auto' }} checked={a.paid} onChange={e => setPaid.mutate({ ids: [a.id], paid: e.target.checked })} /> pago</label></td></tr>)}</tbody></table></div>

    <div className="card"><h3>Despesas</h3>
      <form className="grid" onSubmit={submit}>
        <input placeholder="Descrição" required value={ex.description} onChange={e => setEx({ ...ex, description: e.target.value })} />
        <input type="number" step="0.01" placeholder="Valor" required value={ex.amount} onChange={e => setEx({ ...ex, amount: e.target.value })} />
        <input type="date" required value={ex.due_date} onChange={e => setEx({ ...ex, due_date: e.target.value })} />
        <select value={ex.recurring} onChange={e => setEx({ ...ex, recurring: e.target.value })}><option value="none">Única</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select>
        <button>Adicionar</button></form>
      <table><tbody>{exps.data?.map(e => <tr key={e.id}><td>{new Date(e.due_date + 'T12:00').toLocaleDateString('pt-BR')}</td>
        <td>{e.description} {e.recurring !== 'none' && <span className="badge">↻ {e.recurring === 'monthly' ? 'mensal' : 'anual'}</span>}{e.parent_id && <span className="badge">↻</span>}</td>
        <td>{brl(e.amount)}</td>
        <td><label className="row" style={{ margin: 0 }}><input type="checkbox" style={{ width: 'auto' }} checked={e.paid} onChange={x => updExp.mutate({ id: e.id, patch: { paid: x.target.checked } })} /> pago</label></td>
        <td style={{ whiteSpace: 'nowrap' }}><button className="link" onClick={() => edit(e)}>editar</button>
          {e.recurring !== 'none' && <button className="link" onClick={() => confirm('Parar de repetir esta despesa nos próximos meses?') && updExp.mutate({ id: e.id, patch: { recurring: 'none' } })}>parar recorrência</button>}
          <button className="link" onClick={() => confirm('Excluir esta despesa?') && delExp.mutate(e.id)}>excluir</button></td></tr>)}</tbody></table></div>
  </>)
}
