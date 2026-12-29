import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import FullCalendar from '@fullcalendar/react'
import type { EventChangeArg } from '@fullcalendar/core'
import timeGridPlugin from '@fullcalendar/timegrid'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import ptBr from '@fullcalendar/core/locales/pt-br'
import { addDays, addMinutes, differenceInMinutes, format, startOfDay } from 'date-fns'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import TodaySessions from '../components/TodaySessions'
import { supabase } from '../lib/supabase'
import { occurrences } from '../lib/recurrence'
import { STATUS_META, type Appointment, type Frequency, type Patient, type Status } from '../lib/types'

const local = (d: Date) => format(d, "yyyy-MM-dd'T'HH:mm")
const HORIZON_DAYS = 365

/** Séries sem data final: garante sessões geradas até ~1 ano à frente. */
async function extendOpenSeries() {
  const { data: series } = await supabase.from('appointment_series').select('*').is('until', null).neq('frequency', 'none')
  for (const s of series ?? []) {
    const { data: last } = await supabase.from('appointments').select('start_at').eq('series_id', s.id).order('start_at', { ascending: false }).limit(1).maybeSingle()
    const lastAt = last ? new Date(last.start_at) : null
    if (lastAt && lastAt > addDays(new Date(), HORIZON_DAYS / 2)) continue
    const rows = occurrences(new Date(s.start_at), s.frequency, addDays(new Date(), HORIZON_DAYS))
      .filter(d => !lastAt || d > lastAt)
      .map(d => ({ patient_id: s.patient_id, series_id: s.id, start_at: d.toISOString(), end_at: addMinutes(d, s.duration_min).toISOString() }))
    if (rows.length) await supabase.from('appointments').insert(rows)
  }
}

export default function Agenda() {
  const qc = useQueryClient(); const formRef = useRef<HTMLFormElement>(null); const selRef = useRef<HTMLDivElement>(null)
  const [formOpen, setFormOpen] = useState(false)
  const refresh = () => qc.invalidateQueries({ queryKey: ['appts'] })
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const [selId, setSelId] = useState<string | null>(null)
  const [form, setForm] = useState({ patient_id: '', start: '', duration: 50, freq: 'weekly' as Frequency, until: '' })
  const [move, setMove] = useState(''); const [err, setErr] = useState('')

  const patients = useQuery({ queryKey: ['patients'], queryFn: async () =>
    (await supabase.from('patients').select('*').order('full_name')).data as Patient[] ?? [] })
  const extended = useQuery({ queryKey: ['extend'], staleTime: Infinity, queryFn: async () => { await extendOpenSeries(); return true } })
  const appts = useQuery({ enabled: !!range && extended.isSuccess, queryKey: ['appts', range], queryFn: async () => {
    const { data, error } = await supabase.from('appointments').select('*, patients(full_name)')
      .gte('start_at', range!.from).lt('start_at', range!.to).order('start_at'); if (error) throw error
    return data as Appointment[] } })
  const today = useQuery({ enabled: extended.isSuccess, queryKey: ['appts', 'today'], queryFn: async () => {
    const start = startOfDay(new Date())
    const { data, error } = await supabase.from('appointments').select('*, patients(full_name)')
      .gte('start_at', start.toISOString()).lt('start_at', addDays(start, 1).toISOString()).order('start_at'); if (error) throw error
    return data as Appointment[] } })
  const sel = appts.data?.find(a => a.id === selId) ?? null
  const onErr = (e: unknown) => setErr((e as Error).message)

  const create = useMutation({ mutationFn: async () => {
    const start = new Date(form.start)
    const { data: series, error } = await supabase.from('appointment_series').insert({
      patient_id: form.patient_id, start_at: start.toISOString(), duration_min: form.duration,
      frequency: form.freq, until: form.until || null }).select().single()
    if (error) throw error
    const until = form.until ? new Date(form.until + 'T23:59') : addDays(start, HORIZON_DAYS)
    const rows = occurrences(start, form.freq, until).map(d => ({
      patient_id: form.patient_id, series_id: series.id, start_at: d.toISOString(), end_at: addMinutes(d, form.duration).toISOString() }))
    const { error: e2 } = await supabase.from('appointments').insert(rows); if (e2) throw e2
  }, onSuccess: () => { refresh(); setForm(f => ({ ...f, start: '' })); setFormOpen(false) }, onError: onErr })

  const update = useMutation({ mutationFn: async (v: { id: string; patch: Record<string, unknown> }) => {
    const { error } = await supabase.from('appointments').update(v.patch).eq('id', v.id); if (error) throw error }, onSuccess: refresh, onError: onErr })
  const remove = useMutation({ mutationFn: async () => { const { error } = await supabase.from('appointments').delete().eq('id', sel!.id); if (error) throw error },
    onSuccess: () => { refresh(); setSelId(null) }, onError: onErr })

  // "Esta e as próximas": desloca todas as sessões futuras agendadas da série
  const moveFuture = useMutation({ mutationFn: async () => {
    const delta = differenceInMinutes(new Date(move), new Date(sel!.start_at))
    const { data, error } = await supabase.from('appointments').select('id, start_at, end_at')
      .eq('series_id', sel!.series_id!).eq('status', 'scheduled').gte('start_at', sel!.start_at); if (error) throw error
    for (const a of data) await supabase.from('appointments').update({
      start_at: addMinutes(new Date(a.start_at), delta).toISOString(), end_at: addMinutes(new Date(a.end_at), delta).toISOString() }).eq('id', a.id)
    const { data: s } = await supabase.from('appointment_series').select('start_at').eq('id', sel!.series_id!).single()
    if (s) await supabase.from('appointment_series').update({ start_at: addMinutes(new Date(s.start_at), delta).toISOString() }).eq('id', sel!.series_id!)
  }, onSuccess: () => { refresh(); setSelId(null); setMove('') }, onError: onErr })

  // Encerrar a recorrência a partir desta sessão (inclusive)
  const endSeries = useMutation({ mutationFn: async () => {
    const { error } = await supabase.from('appointments').delete().eq('series_id', sel!.series_id!).eq('status', 'scheduled').gte('start_at', sel!.start_at)
    if (error) throw error
    await supabase.from('appointment_series').update({ until: format(addDays(new Date(sel!.start_at), -1), 'yyyy-MM-dd') }).eq('id', sel!.series_id!)
  }, onSuccess: () => { refresh(); setSelId(null) }, onError: onErr })

  const onChange = (i: EventChangeArg) => update.mutate({ id: i.event.id, patch: { start_at: i.event.start!.toISOString(), end_at: (i.event.end ?? addMinutes(i.event.start!, 50)).toISOString() } },
    { onError: () => i.revert() })
  const submit = (e: FormEvent) => { e.preventDefault(); setErr(''); create.mutate() }
  useEffect(() => { if (formOpen) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [formOpen, form.start])
  useEffect(() => { if (selId) selRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [selId])
  const active = patients.data?.filter(p => p.active) ?? []

  return (<>
    <div className="row"><h1 style={{ flex: 1 }}>Agenda</h1>
      <button onClick={() => setFormOpen(!formOpen)}>{formOpen ? 'Fechar' : 'Agendar sessão'}</button></div>
    {today.data && <TodaySessions sessions={today.data} onStatus={(id, status) => update.mutate({ id, patch: { status } })} />}
    {formOpen && <form ref={formRef} className="card grid" onSubmit={submit}>
      <div><label>Paciente</label><select required value={form.patient_id} onChange={e => setForm({ ...form, patient_id: e.target.value })}>
        <option value="">Selecione…</option>{active.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></div>
      <div><label>Início</label><input type="datetime-local" required value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} /></div>
      <div><label>Duração (min)</label><input type="number" min={10} value={form.duration} onChange={e => setForm({ ...form, duration: +e.target.value })} /></div>
      <div><label>Repetição</label><select value={form.freq} onChange={e => setForm({ ...form, freq: e.target.value as Frequency })}>
        <option value="none">Não repete</option><option value="weekly">Semanal</option><option value="biweekly">Quinzenal</option><option value="monthly">Mensal</option></select></div>
      <div><label>Até (opcional)</label><input type="date" value={form.until} onChange={e => setForm({ ...form, until: e.target.value })} /></div>
      <div style={{ alignSelf: 'end' }}><button disabled={create.isPending}>Agendar</button></div>
    </form>}
    {err && <p className="err">{err}</p>}
    <div className="row" style={{ marginBottom: 8 }}>{Object.values(STATUS_META).map(m =>
      <span key={m.label} className="mut"><span className="dot" style={{ background: m.color }} />{m.label}</span>)}
      <span className="mut">Clique num horário vazio para agendar; arraste para remarcar.</span></div>

    {sel && <div className="card" ref={selRef}><div className="row"><b style={{ flex: 1 }}>{sel.patients?.full_name} — {new Date(sel.start_at).toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short' })}</b>
      <Link to={`/pacientes/${sel.patient_id}?aba=Prontuário`}>Abrir prontuário</Link>
      <button className="link" onClick={() => setSelId(null)}>fechar</button></div>
      <div className="row" style={{ marginTop: 8 }}>{(Object.keys(STATUS_META) as Status[]).map(s =>
        <button key={s} className={sel.status === s ? '' : 'ghost'} onClick={() => update.mutate({ id: sel.id, patch: { status: s } })}>
          <span className="dot" style={{ background: STATUS_META[s].color }} />{STATUS_META[s].label}</button>)}</div>
      {sel.series_id && <div className="row" style={{ marginTop: 12 }}>
        <label style={{ margin: 0 }}>Mudar esta e as próximas para</label>
        <input type="datetime-local" style={{ width: 'auto' }} value={move} onChange={e => setMove(e.target.value)} />
        <button className="ghost" disabled={!move} onClick={() => moveFuture.mutate()}>Aplicar</button>
        <button className="ghost" onClick={() => confirm('Encerrar a recorrência? Esta e as próximas sessões agendadas serão removidas.') && endSeries.mutate()}>Encerrar recorrência daqui</button></div>}
      <p><button className="link" onClick={() => confirm('Excluir só esta sessão?') && remove.mutate()}>excluir só esta sessão</button></p></div>}

    <div className="card"><FullCalendar plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin]} locale={ptBr}
      initialView={window.innerWidth < 760 ? 'timeGridDay' : 'timeGridWeek'} height="auto" slotMinTime="07:00:00" slotMaxTime="22:00:00" allDaySlot={false}
      nowIndicator selectable editable selectMirror
      headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay' }}
      datesSet={d => setRange({ from: d.start.toISOString(), to: d.end.toISOString() })}
      events={appts.data?.map(a => ({ id: a.id, title: a.patients?.full_name ?? '', start: a.start_at, end: a.end_at, classNames: a.status === 'cancelled' ? ['cancelled'] : [],
        backgroundColor: STATUS_META[a.status].color, borderColor: STATUS_META[a.status].color }))}
      select={i => { setForm(f => ({ ...f, start: local(i.view.type === 'dayGridMonth' ? addMinutes(i.start, 9 * 60) : i.start), duration: i.view.type === 'dayGridMonth' ? f.duration : Math.max(differenceInMinutes(i.end, i.start), 30) }))
        setFormOpen(true) }}
      eventDrop={onChange} eventResize={onChange}
      eventClick={i => { setSelId(i.event.id); setMove(local(i.event.start!)) }} /></div>
  </>)
}
