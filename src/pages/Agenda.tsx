import { useState, type FormEvent } from 'react'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import ptBr from '@fullcalendar/core/locales/pt-br'
import { addMinutes } from 'date-fns'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { occurrences } from '../lib/recurrence'
import { STATUS_META, type Appointment, type Frequency, type Patient, type Status } from '../lib/types'

export default function Agenda() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: ['appts'] })
  const [sel, setSel] = useState<Appointment | null>(null)
  const [form, setForm] = useState({ patient_id: '', start: '', duration: 50, freq: 'weekly' as Frequency, until: '' })

  const patients = useQuery({ queryKey: ['patients'], queryFn: async () =>
    (await supabase.from('patients').select('*').eq('active', true).order('full_name')).data as Patient[] ?? [] })
  const appts = useQuery({ queryKey: ['appts'], queryFn: async () => {
    const { data, error } = await supabase.from('appointments').select('*, patients(full_name)').order('start_at'); if (error) throw error
    return data as Appointment[] } })

  const create = useMutation({ mutationFn: async () => {
    const start = new Date(form.start)
    const { data: series, error } = await supabase.from('appointment_series').insert({
      patient_id: form.patient_id, start_at: start.toISOString(), duration_min: form.duration,
      frequency: form.freq, until: form.until || null }).select().single()
    if (error) throw error
    const rows = occurrences(start, form.freq, form.until ? new Date(form.until) : undefined).map(d => ({
      patient_id: form.patient_id, series_id: series.id, start_at: d.toISOString(), end_at: addMinutes(d, form.duration).toISOString() }))
    const { error: e2 } = await supabase.from('appointments').insert(rows); if (e2) throw e2
  }, onSuccess: refresh })

  const setStatus = useMutation({ mutationFn: async (s: Status) => {
    const { error } = await supabase.from('appointments').update({ status: s }).eq('id', sel!.id); if (error) throw error
  }, onSuccess: () => { refresh(); setSel(null) } })

  const remove = useMutation({ mutationFn: async () => { const { error } = await supabase.from('appointments').delete().eq('id', sel!.id); if (error) throw error },
    onSuccess: () => { refresh(); setSel(null) } })
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate() }
  return (<>
    <h1>Agenda</h1>
    <form className="card grid" onSubmit={submit}>
      <div><label>Paciente</label><select required value={form.patient_id} onChange={e => setForm({ ...form, patient_id: e.target.value })}>
        <option value="">Selecione…</option>{patients.data?.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></div>
      <div><label>Início</label><input type="datetime-local" required value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} /></div>
      <div><label>Duração (min)</label><input type="number" value={form.duration} onChange={e => setForm({ ...form, duration: +e.target.value })} /></div>
      <div><label>Repetição</label><select value={form.freq} onChange={e => setForm({ ...form, freq: e.target.value as Frequency })}>
        <option value="none">Não repete</option><option value="weekly">Semanal</option><option value="biweekly">Quinzenal</option><option value="monthly">Mensal</option></select></div>
      <div><label>Até (opcional)</label><input type="date" value={form.until} onChange={e => setForm({ ...form, until: e.target.value })} /></div>
      <div style={{ alignSelf: 'end' }}><button>Agendar</button></div>
    </form>
    <div className="row" style={{ marginBottom: 8 }}>{Object.values(STATUS_META).map(m =>
      <span key={m.label}><span className="dot" style={{ background: m.color }} />{m.label}</span>)}</div>
    <div className="card"><FullCalendar plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin]} locale={ptBr}
      initialView="timeGridWeek" height="auto" slotMinTime="07:00:00" slotMaxTime="22:00:00" allDaySlot={false}
      headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay' }}
      events={appts.data?.map(a => ({ id: a.id, title: a.patients?.full_name ?? '', start: a.start_at, end: a.end_at,
        backgroundColor: STATUS_META[a.status].color, borderColor: STATUS_META[a.status].color }))}
      eventClick={i => setSel(appts.data!.find(a => a.id === i.event.id) ?? null)} /></div>
    {sel && <div className="card"><b>{sel.patients?.full_name}</b> — {new Date(sel.start_at).toLocaleString('pt-BR')}
      <div className="row" style={{ marginTop: 8 }}>{(Object.keys(STATUS_META) as Status[]).map(s =>
        <button key={s} className={sel.status === s ? '' : 'ghost'} onClick={() => setStatus.mutate(s)}>
          <span className="dot" style={{ background: STATUS_META[s].color }} />{STATUS_META[s].label}</button>)}
        <button className="link" onClick={() => confirm('Excluir esta sessão?') && remove.mutate()}>excluir</button>
        <button className="link" onClick={() => setSel(null)}>fechar</button></div></div>}
  </>)
}
