import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import FullCalendar from '@fullcalendar/react'
import type { EventChangeArg } from '@fullcalendar/core'
import timeGridPlugin from '@fullcalendar/timegrid'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import ptBr from '@fullcalendar/core/locales/pt-br'
import { addDays, addMinutes, differenceInCalendarDays, differenceInMinutes, format, startOfDay, isSameDay } from 'date-fns'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import AppointmentEditor, { type AppointmentPatch } from '../components/AppointmentEditor'
import Modal from '../components/Modal'
import AppointmentForm from '../components/AppointmentForm'
import ColorDots from '../components/ColorDots'
import EventMenu from '../components/EventMenu'
import TodaySessions from '../components/TodaySessions'
import { emptyDraft, type AppointmentDraft } from '../lib/appointmentDraft'
import { useGoogleCalendar } from '../lib/googleCalendar'
import { useSyncStatus } from '../lib/googleSync'
import { supabase } from '../lib/supabase'
import { showToast } from '../lib/toast'
import { occurrences, type RecurrenceRule } from '../lib/recurrence'
import { eventColor, eventTitle, STATUS_META, type Appointment, type Patient, type Status } from '../lib/types'

const dateTimeFields = (d: Date) => ({ date: format(d, 'yyyy-MM-dd'), time: format(d, 'HH:mm') })
const HORIZON_DAYS = 365

/** Séries sem data final: garante sessões geradas até ~1 ano à frente. */
async function extendOpenSeries() {
  const { data: series } = await supabase.from('appointment_series').select('*').is('until', null).neq('frequency', 'none')
  for (const s of series ?? []) {
    const { data: last } = await supabase.from('appointments').select('start_at, location, reminder_min').eq('series_id', s.id).order('start_at', { ascending: false }).limit(1).maybeSingle()
    const lastAt = last ? new Date(last.start_at) : null
    if (lastAt && lastAt > addDays(new Date(), HORIZON_DAYS / 2)) continue
    const rows = occurrences(new Date(s.start_at), s.frequency, { until: addDays(new Date(), HORIZON_DAYS), rule: s.rule })
      .filter(d => !lastAt || d > lastAt)
      .map(d => ({ patient_id: s.patient_id, title: s.title, color: s.color, series_id: s.id, location: last?.location ?? null, reminder_min: last?.reminder_min ?? null, start_at: d.toISOString(), end_at: addMinutes(d, s.duration_min).toISOString() }))
    if (rows.length) await supabase.from('appointments').insert(rows)
  }
}

const shiftWeekdays = (rule: RecurrenceRule | null, days: number) => rule && { ...rule, weekdays: rule.weekdays.map(w => (((w + days) % 7) + 7) % 7) }

/** Mostra das 7h às 22h e amplia quando há algo marcado fora desse horário. */
function visibleHours(items: { start: string; end?: string }[]) {
  let from = 7, to = 22
  for (const item of items) {
    const start = new Date(item.start), end = new Date(item.end ?? item.start)
    if (!isSameDay(start, end)) return { slotMinTime: '00:00:00', slotMaxTime: '24:00:00' }
    from = Math.min(from, start.getHours()); to = Math.max(to, end.getHours() + (end.getMinutes() ? 1 : 0))
  }
  return { slotMinTime: `${String(from).padStart(2, '0')}:00:00`, slotMaxTime: `${to}:00:00` }
}

export default function Agenda() {
  const qc = useQueryClient()
  const [formOpen, setFormOpen] = useState(false)
  // Sem esperar: 'appts' inclui a sincronização com o Google, que pode levar minutos.
  const refresh = () => { qc.invalidateQueries({ queryKey: ['appts'] }) }
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const [selId, setSelId] = useState<string | null>(null)
  const [form, setForm] = useState<AppointmentDraft>(emptyDraft)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null); const closeMenu = useCallback(() => setMenu(null), [])
  const [err, setErr] = useState('')

  const patients = useQuery({ queryKey: ['patients'], queryFn: async () =>
    (await supabase.from('patients').select('*').order('full_name')).data as Patient[] ?? [] })
  const extended = useQuery({ queryKey: ['extend'], staleTime: Infinity, queryFn: async () => { await extendOpenSeries(); return true } })
  const appts = useQuery({ enabled: !!range && extended.isSuccess, queryKey: ['appts', range], queryFn: async () => {
    const { data, error } = await supabase.from('appointments').select('*, patients(full_name)')
      .gte('start_at', range!.from).lt('start_at', range!.to).order('start_at'); if (error) throw error
    return data as Appointment[] } })
  const google = useGoogleCalendar(range); const sync = useSyncStatus()
  const runGoogle = (action: () => Promise<void>) => { setErr(''); action().catch((e: Error) => setErr(e.message)) }
  const today = useQuery({ enabled: extended.isSuccess, queryKey: ['appts', 'today'], queryFn: async () => {
    const start = startOfDay(new Date())
    const { data, error } = await supabase.from('appointments').select('*, patients(full_name)')
      .gte('start_at', start.toISOString()).lt('start_at', addDays(start, 1).toISOString()).order('start_at'); if (error) throw error
    return data as Appointment[] } })
  const sel = appts.data?.find(a => a.id === selId) ?? null
  const onErr = (e: unknown) => setErr((e as Error).message)

  const create = useMutation({ meta: { done: 'Agendado' }, mutationFn: async () => {
    const start = new Date(`${form.date}T${form.time}`)
    const custom = form.freq === 'custom'
    const count = custom && form.ends === 'after' ? form.count : undefined
    const until = form.until && (!custom || form.ends === 'on') ? form.until : null
    const dates = occurrences(start, form.freq, { until: until ? new Date(`${until}T23:59`) : undefined, count, rule: form.rule })
    if (!dates.length) throw new Error('Nenhuma data cabe nessa repetição. Confira a data final.')
    const subject = form.kind === 'session' ? { patient_id: form.patient_id, title: null, color: null } : { patient_id: null, title: form.title.trim(), color: form.color }
    let seriesId: string | null = null
    if (form.freq !== 'none') {
      const { data: series, error } = await supabase.from('appointment_series').insert({
        ...subject, start_at: dates[0].toISOString(), duration_min: form.duration, frequency: form.freq, rule: custom ? form.rule : null,
        // Série com número de vezes já nasce completa: a data final impede que seja estendida depois.
        until: count ? format(dates[dates.length - 1], 'yyyy-MM-dd') : until }).select('id').single()
      if (error) throw error
      seriesId = series.id
    }
    const { error } = await supabase.from('appointments').insert(dates.map(d => ({
      ...subject, ...form.details, series_id: seriesId, start_at: d.toISOString(), end_at: addMinutes(d, form.duration).toISOString() })))
    if (error) {
      if (seriesId) await supabase.from('appointment_series').delete().eq('id', seriesId)
      throw error
    }
  }, onSuccess: () => { refresh(); setForm(emptyDraft); setFormOpen(false) }, onError: onErr })

  const update = useMutation({ mutationFn: async (v: { id: string; patch: Record<string, unknown> }) => {
    const { error } = await supabase.from('appointments').update(v.patch).eq('id', v.id); if (error) throw error }, onMutate: () => setErr(''), onSuccess: refresh, onError: onErr })
  const remove = useMutation({ meta: { done: 'Horário excluído' }, mutationFn: async () => { const { error } = await supabase.from('appointments').delete().eq('id', sel!.id); if (error) throw error },
    onSuccess: () => { refresh(); setSelId(null) }, onError: onErr })

  const save = useMutation({ mutationFn: async ({ item, patch, scope }: { item: Appointment; patch: AppointmentPatch; scope: 'one' | 'next' }) => {
    const table = () => supabase.from('appointments')
    const { error } = await table().update(patch).eq('id', item.id); if (error) throw error
    if (scope === 'one' || !item.series_id) return
    // Participantes ficam só nesta sessão: cada sessão convidada manda um e-mail.
    const { start_at, end_at, attendees: _, status: __, ...shared } = patch
    const { data: next, error: nextError } = await table().select('id, start_at').eq('series_id', item.series_id).eq('status', 'scheduled').gt('start_at', item.start_at).neq('id', item.id); if (nextError) throw nextError
    const leavePrevious = shared.patient_id && { attendees: [], meet_url: null }
    const shift = start_at ? differenceInMinutes(new Date(start_at), new Date(item.start_at)) : 0
    const duration = start_at && end_at ? differenceInMinutes(new Date(end_at), new Date(start_at)) : null
    for (const a of next) {
      const from = addMinutes(new Date(a.start_at), shift)
      const { error } = await table().update({ ...shared, ...leavePrevious, ...(duration && { start_at: from.toISOString(), end_at: addMinutes(from, duration).toISOString() }) }).eq('id', a.id); if (error) throw error
    }
    if (!duration && !shared.title && !shared.patient_id) return
    const { data: series, error: seriesError } = await supabase.from('appointment_series').select('start_at, rule').eq('id', item.series_id).single(); if (seriesError) throw seriesError
    const dayShift = start_at ? differenceInCalendarDays(new Date(start_at), new Date(item.start_at)) : 0
    const { error: updateError } = await supabase.from('appointment_series').update({ ...(shared.title && { title: shared.title }), ...(shared.patient_id && { patient_id: shared.patient_id }),
      ...(duration && { start_at: addMinutes(new Date(series.start_at), shift).toISOString(), rule: shiftWeekdays(series.rule, dayShift), duration_min: duration }) }).eq('id', item.series_id); if (updateError) throw updateError
  }, onMutate: () => setErr(''), onSettled: refresh, onError: onErr,
    // Ao criar ou remover só o link do Meet, a janela continua aberta para copiar o link.
    onSuccess: (_, { patch }) => { if (Object.keys(patch).join() !== 'meet_url') setSelId(null) } })

  // Encerrar a recorrência a partir desta sessão (inclusive)
  const endSeries = useMutation({ meta: { done: 'Recorrência encerrada' }, mutationFn: async () => {
    const { error } = await supabase.from('appointments').delete().eq('series_id', sel!.series_id!).eq('status', 'scheduled').gte('start_at', sel!.start_at)
    if (error) throw error
    const { error: seriesError } = await supabase.from('appointment_series').update({ until: format(addDays(new Date(sel!.start_at), -1), 'yyyy-MM-dd') }).eq('id', sel!.series_id!); if (seriesError) throw seriesError
  }, onSuccess: () => { refresh(); setSelId(null) }, onError: onErr })

  const onChange = (i: EventChangeArg) => update.mutate({ id: i.event.id, patch: { start_at: i.event.start!.toISOString(), end_at: (i.event.end ?? addMinutes(i.event.start!, 50)).toISOString() } },
    { onError: () => i.revert() })
  const setStatus = ({ id, start_at }: Appointment, status: Status) => {
    if (status === 'confirmed' && new Date(start_at) > new Date() && !confirm('Essa sessão ainda não começou. Marcar como realizada mesmo assim?')) return
    update.mutate({ id, patch: { status } })
  }
  const setColor = (id: string, color: string) => update.mutate({ id, patch: { color } })
  const menuEvent = appts.data?.find(a => a.id === menu?.id)
  const openForm = () => { setErr(''); setFormOpen(true) }
  const saveChanges = (item: Appointment, patch: AppointmentPatch, scope: 'one' | 'next') => {
    if (Object.keys(patch).length) return save.mutate({ item, patch, scope })
    showToast('Nada mudou'); setSelId(null)
  }
  const active = patients.data?.filter(p => p.active) ?? []

  return (<>
    <div className="row"><h1 style={{ flex: 1 }}>Agenda</h1>
      {google.connected ? <><button className="link" onClick={() => runGoogle(google.disconnect)}>Desconectar Google</button>
        <button className="ghost" disabled={sync.syncing} onClick={sync.syncNow}>{sync.syncing ? 'Sincronizando…' : 'Sincronizar agenda'}</button></>
        : !google.loading && <button className="ghost" onClick={() => runGoogle(google.connect)}>Conectar Google Agenda</button>}
      <button onClick={openForm}>Agendar</button></div>
    {today.data && <TodaySessions sessions={today.data} onStatus={setStatus} />}
    {formOpen && <Modal title="Agendar" error={err} onClose={() => setFormOpen(false)}><AppointmentForm draft={form} patients={active} pending={create.isPending} onChange={patch => setForm(f => ({ ...f, ...patch }))} onSubmit={() => { setErr(''); create.mutate() }} /></Modal>}
    {[!formOpen && !sel && err, google.warning, google.connected && sync.warning].map(w => w && <p key={w} className="err" role="alert">{w}</p>)}
    <div className="row" style={{ marginBottom: 8 }}>{Object.values(STATUS_META).map(m =>
      <span key={m.label} className="mut"><span className="dot" style={{ background: m.color }} />{m.label}</span>)}
      {google.connected && <span className="mut"><span className="dot google-dot" />Google Agenda{sync.syncedAt > 0 && ` (sincronizado às ${format(sync.syncedAt, 'HH:mm')})`}</span>}
      <span className="mut">Clique num horário vazio para agendar; arraste para remarcar; clique com o botão direito para mudar a situação ou a cor.</span></div>

    {sel && <Modal title={eventTitle(sel)} error={err} onClose={() => setSelId(null)}><div className="row"><span className="mut" style={{ flex: 1 }}>{new Date(sel.start_at).toLocaleDateString('pt-BR', { dateStyle: 'full' })}, das {format(new Date(sel.start_at), 'HH:mm')} às {format(new Date(sel.end_at), 'HH:mm')}</span>
      {sel.patient_id && <Link to={`/pacientes/${sel.patient_id}?aba=Prontuário`}>Abrir prontuário</Link>}</div>
      <div className="row" style={{ marginTop: 8 }}>{sel.patient_id ? (Object.keys(STATUS_META) as Status[]).map(s =>
        <button key={s} className={sel.status === s ? '' : 'ghost'} onClick={() => setStatus(sel, s)}>
          <span className="dot" style={{ background: STATUS_META[s].color }} />{STATUS_META[s].label}</button>)
        : <ColorDots value={sel.color} onPick={color => setColor(sel.id, color)} />}</div>
      <AppointmentEditor key={JSON.stringify([sel.id, sel.patient_id, sel.title, sel.start_at, sel.end_at, sel.location, sel.description, sel.reminder_min, sel.attendees])} item={sel} patients={patients.data ?? []} googleConnected={google.connected} pending={save.isPending} onSave={(patch, scope) => saveChanges(sel, patch, scope)} />
      {sel.series_id && <button className="link" onClick={() => confirm('Encerrar a recorrência? Este e os próximos horários agendados serão removidos.') && endSeries.mutate()}>encerrar recorrência daqui</button>}
      <button className="link" onClick={() => confirm('Excluir só este horário?') && remove.mutate()}>excluir só este horário</button></Modal>}

    <div className="card"><FullCalendar plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin]} locale={ptBr}
      initialView={window.innerWidth < 760 ? 'timeGridDay' : 'timeGridWeek'} height="auto" {...visibleHours([...(appts.data ?? []).map(a => ({ start: a.start_at, end: a.end_at })), ...google.events.filter(e => !e.allDay)])} allDaySlot={google.events.some(e => e.allDay)} eventAllow={span => !span.allDay}
      nowIndicator selectable editable selectMirror
      headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay' }}
      datesSet={d => setRange({ from: d.start.toISOString(), to: d.end.toISOString() })}
      events={[...(appts.data ?? []).map(a => ({ id: a.id, title: eventTitle(a), start: a.start_at, end: a.end_at, classNames: a.status === 'cancelled' ? ['cancelled'] : [],
        backgroundColor: eventColor(a), borderColor: eventColor(a), textColor: a.patient_id ? STATUS_META[a.status].ink : '#ffffff' })),
        ...google.events.map(({ url, ...e }) => ({ ...e, editable: false, classNames: ['google-event'], extendedProps: { googleUrl: url } }))]}
      eventDidMount={i => !i.event.extendedProps.googleUrl && i.el.addEventListener('contextmenu', e => { e.preventDefault(); setMenu({ id: i.event.id, x: e.clientX, y: e.clientY }) })}
      select={i => { setForm(f => ({ ...f, ...dateTimeFields(i.allDay ? addMinutes(i.start, 9 * 60) : i.start), duration: i.allDay ? f.duration : Math.max(differenceInMinutes(i.end, i.start), 30) }))
        openForm() }}
      eventDrop={onChange} eventResize={onChange}
      eventClick={i => { if (i.event.extendedProps.googleUrl) { window.open(i.event.extendedProps.googleUrl, '_blank', 'noopener'); return }
        setErr(''); setSelId(i.event.id) }} /></div>
    {menu && menuEvent && <EventMenu event={menuEvent} x={menu.x} y={menu.y} onClose={closeMenu}
      onStatus={s => { setStatus(menuEvent, s); closeMenu() }} onColor={c => { setColor(menuEvent.id, c); closeMenu() }} />}
  </>)
}
