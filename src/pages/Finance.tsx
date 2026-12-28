import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, startOfMonth, endOfMonth, getDaysInMonth } from 'date-fns'
import { supabase } from '../lib/supabase'
import { brl, type Appointment, type Expense } from '../lib/types'

export default function Finance() {
  const qc = useQueryClient()
  const [month, setMonth] = useState(format(new Date(), 'yyyy-MM'))
  const from = startOfMonth(new Date(month + '-01T12:00')); const to = endOfMonth(from)

  const appts = useQuery({ queryKey: ['fin', month], queryFn: async () => {
    const { data, error } = await supabase.from('appointments').select('*, patients(full_name)')
      .in('status', ['confirmed', 'no_show']).gte('start_at', from.toISOString()).lte('start_at', to.toISOString()).order('start_at')
    if (error) throw error; return data as Appointment[] } })
  const exps = useQuery({ queryKey: ['exp', month], queryFn: async () => {
    // Gera as cópias do mês para despesas recorrentes (modelo = sem parent_id)
    const mStart = format(from, 'yyyy-MM-dd'); const mEnd = format(to, 'yyyy-MM-dd')
    const { data: tpl } = await supabase.from('expenses').select('*').neq('recurring', 'none').is('parent_id', null).lt('due_date', mStart)
    const { data: have } = await supabase.from('expenses').select('parent_id').not('parent_id', 'is', null).gte('due_date', mStart).lte('due_date', mEnd)
    const made = new Set((have ?? []).map(h => h.parent_id))
    const rows = (tpl ?? []).filter(t => !made.has(t.id) && (t.recurring === 'monthly' || new Date(t.due_date + 'T12:00').getMonth() === from.getMonth()))
      .map(t => ({ description: t.description, amount: t.amount, recurring: 'none', parent_id: t.id, paid: false,
        due_date: format(new Date(from.getFullYear(), from.getMonth(), Math.min(+t.due_date.slice(8), getDaysInMonth(from))), 'yyyy-MM-dd') }))
    if (rows.length) await supabase.from('expenses').insert(rows)
    const { data, error } = await supabase.from('expenses').select('*')
      .gte('due_date', format(from, 'yyyy-MM-dd')).lte('due_date', format(to, 'yyyy-MM-dd')).order('due_date')
    if (error) throw error; return data as Expense[] } })

  const byPatient = useMemo(() => {
    const m = new Map<string, { name: string; sessions: number; total: number; open: number }>()
    for (const a of appts.data ?? []) {
      const r = m.get(a.patient_id) ?? { name: a.patients?.full_name ?? '', sessions: 0, total: 0, open: 0 }
      r.sessions++; r.total += a.price ?? 0; if (!a.paid) r.open += a.price ?? 0; m.set(a.patient_id, r)
    }
    return [...m.values()]
  }, [appts.data])
  const income = byPatient.reduce((s, r) => s + r.total, 0)
  const spent = (exps.data ?? []).reduce((s, e) => s + e.amount, 0)

  const togglePaid = useMutation({ mutationFn: async (v: { id: string; paid: boolean }) =>
    { await supabase.from('appointments').update({ paid: v.paid }).eq('id', v.id) },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fin'] }) })
  const toggleExp = useMutation({ mutationFn: async (v: { id: string; paid: boolean }) =>
    { await supabase.from('expenses').update({ paid: v.paid }).eq('id', v.id) },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['exp'] }) })

  const [ex, setEx] = useState({ description: '', amount: '', due_date: '', recurring: 'none' })
  const addExp = useMutation({ mutationFn: async () => {
    const { error } = await supabase.from('expenses').insert({ ...ex, amount: Number(ex.amount) }); if (error) throw error },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['exp'] }); setEx({ description: '', amount: '', due_date: '', recurring: 'none' }) } })
  const submit = (e: FormEvent) => { e.preventDefault(); addExp.mutate() }

  return (<>
    <div className="row"><h1 style={{ flex: 1 }}>Financeiro</h1><input type="month" style={{ width: 'auto' }} value={month} onChange={e => setMonth(e.target.value)} /></div>
    <div className="grid"><div className="card">Receita<h2>{brl(income)}</h2></div><div className="card">Despesas<h2>{brl(spent)}</h2></div>
      <div className="card">Saldo<h2>{brl(income - spent)}</h2></div></div>
    <div className="card"><h3>A cobrar por paciente</h3><table><thead><tr><th>Paciente</th><th>Sessões</th><th>Total</th><th>Em aberto</th></tr></thead>
      <tbody>{byPatient.map(r => <tr key={r.name}><td>{r.name}</td><td>{r.sessions}</td><td>{brl(r.total)}</td><td>{brl(r.open)}</td></tr>)}</tbody></table></div>
    <div className="card"><h3>Sessões do mês</h3><table><tbody>{appts.data?.map(a => <tr key={a.id}>
      <td>{new Date(a.start_at).toLocaleDateString('pt-BR')}</td><td>{a.patients?.full_name}</td>
      <td>{a.status === 'no_show' ? 'Falta' : 'Realizada'}</td><td>{brl(a.price ?? 0)}</td>
      <td><label><input type="checkbox" style={{ width: 'auto' }} checked={a.paid} onChange={e => togglePaid.mutate({ id: a.id, paid: e.target.checked })} /> pago</label></td></tr>)}</tbody></table></div>
    <div className="card"><h3>Despesas</h3>
      <form className="grid" onSubmit={submit}>
        <input placeholder="Descrição" required value={ex.description} onChange={e => setEx({ ...ex, description: e.target.value })} />
        <input type="number" step="0.01" placeholder="Valor" required value={ex.amount} onChange={e => setEx({ ...ex, amount: e.target.value })} />
        <input type="date" required value={ex.due_date} onChange={e => setEx({ ...ex, due_date: e.target.value })} />
        <select value={ex.recurring} onChange={e => setEx({ ...ex, recurring: e.target.value })}><option value="none">Única</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select>
        <button>Adicionar</button></form>
      <table><tbody>{exps.data?.map(e => <tr key={e.id}><td>{e.due_date}</td><td>{e.description}{e.recurring !== 'none' && ' ↻'}</td><td>{brl(e.amount)}</td>
        <td><label><input type="checkbox" style={{ width: 'auto' }} checked={e.paid} onChange={x => toggleExp.mutate({ id: e.id, paid: x.target.checked })} /> pago</label></td></tr>)}</tbody></table></div>
  </>)
}
