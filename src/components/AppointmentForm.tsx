import type { FormEvent, Ref } from 'react'
import { durationUntil, endTime, isNextDay, type AppointmentDraft } from '../lib/appointmentDraft'
import { weekdayPosition, type RecurrenceRule } from '../lib/recurrence'
import type { Frequency, Patient } from '../lib/types'
import ColorDots from './ColorDots'
import DetailFields from './DetailFields'

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const POSITIONS = ['primeira', 'segunda', 'terceira', 'quarta', 'última']
const UNITS = { day: ['dia', 'dias'], week: ['semana', 'semanas'], month: ['mês', 'meses'], year: ['ano', 'anos'] }

function weekdayInMonthLabel(d: Date) {
  const masculine = d.getDay() === 0 || d.getDay() === 6
  const position = POSITIONS[weekdayPosition(d) - 1]
  return `${masculine ? 'No' : 'Na'} ${masculine ? position.replace(/a$/, 'o') : position} ${WEEKDAYS[d.getDay()]}${masculine ? '' : '-feira'}`
}

export default function AppointmentForm({ ref, draft, patients, pending, onChange, onSubmit }: {
  ref: Ref<HTMLFormElement>; draft: AppointmentDraft; patients: Patient[]; pending: boolean
  onChange: (patch: Partial<AppointmentDraft>) => void; onSubmit: () => void }) {
  const { rule } = draft
  const start = draft.date ? new Date(`${draft.date}T12:00`) : null
  const weekdays = rule.weekdays.length ? rule.weekdays : start ? [start.getDay()] : []
  const changeRule = (patch: Partial<RecurrenceRule>) => onChange({ rule: { ...rule, ...patch } })
  const toggleWeekday = (w: number) => {
    const next = weekdays.includes(w) ? weekdays.filter(x => x !== w) : [...weekdays, w]
    if (next.length) changeRule({ weekdays: next })
  }
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit() }

  return <form ref={ref} className="card" onSubmit={submit}>
    <div className="row" role="group" aria-label="Tipo">
      <button type="button" className={draft.kind === 'session' ? '' : 'ghost'} aria-pressed={draft.kind === 'session'} onClick={() => onChange({ kind: 'session', freq: 'weekly' })}>Sessão</button>
      <button type="button" className={draft.kind === 'commitment' ? '' : 'ghost'} aria-pressed={draft.kind === 'commitment'} onClick={() => onChange({ kind: 'commitment', freq: 'none' })}>Compromisso</button></div>
    <div className="grid">
      {draft.kind === 'session'
        ? <div><label htmlFor="patient">Paciente</label><select id="patient" required value={draft.patient_id} onChange={e => onChange({ patient_id: e.target.value })}>
          <option value="">Selecione…</option>{patients.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></div>
        : <div><label htmlFor="title">Título</label><input id="title" required maxLength={120} placeholder="Ex.: Supervisão" value={draft.title} onChange={e => onChange({ title: e.target.value })} /></div>}
      <div><label htmlFor="date">Data</label><input id="date" type="date" required value={draft.date} onChange={e => onChange({ date: e.target.value })} /></div>
      <div><label htmlFor="time">Início</label><input id="time" type="time" required value={draft.time} onChange={e => onChange({ time: e.target.value })} /></div>
      <div><label htmlFor="end">Fim{isNextDay(draft.time, draft.duration) && ' (no dia seguinte)'}</label>
        <input id="end" type="time" required disabled={!draft.time} value={endTime(draft.time, draft.duration)} onChange={e => e.target.value && onChange({ duration: durationUntil(draft.time, e.target.value) })} /></div>
      <div><label htmlFor="freq">Repetição</label><select id="freq" value={draft.freq} onChange={e => onChange({ freq: e.target.value as Frequency })}>
        <option value="none">Não repete</option><option value="weekly">Semanal</option><option value="biweekly">Quinzenal</option><option value="monthly">Mensal</option><option value="custom">Personalizada…</option></select></div>
      {draft.freq !== 'none' && draft.freq !== 'custom' && <div><label htmlFor="until">Até (opcional)</label><input id="until" type="date" min={draft.date} value={draft.until} onChange={e => onChange({ until: e.target.value })} /></div>}
    </div>

    {draft.freq === 'custom' && <fieldset className="recurrence"><legend>Repetição personalizada</legend>
      <div className="row"><span>Repetir a cada</span>
        <input type="number" className="short" aria-label="Intervalo" min={1} max={99} required value={rule.interval || ''} onChange={e => changeRule({ interval: +e.target.value })} />
        <select className="auto" aria-label="Unidade" value={rule.unit} onChange={e => changeRule({ unit: e.target.value as RecurrenceRule['unit'] })}>
          {Object.entries(UNITS).map(([value, [one, many]]) => <option key={value} value={value}>{rule.interval > 1 ? many : one}</option>)}</select></div>
      {rule.unit === 'week' && <div className="row" role="group" aria-label="Repetir em">{WEEKDAYS.map((name, w) =>
        <button key={name} type="button" className={`weekday ${weekdays.includes(w) ? '' : 'ghost'}`} aria-label={name} aria-pressed={weekdays.includes(w)} onClick={() => toggleWeekday(w)}>{name[0].toUpperCase()}</button>)}</div>}
      {rule.unit === 'month' && start && <select className="auto" aria-label="Dia do mês" value={rule.monthlyBy} onChange={e => changeRule({ monthlyBy: e.target.value as RecurrenceRule['monthlyBy'] })}>
        <option value="date">No dia {start.getDate()}</option><option value="weekday">{weekdayInMonthLabel(start)}</option></select>}
      <div className="row"><span>Termina</span>
        <select className="auto" aria-label="Término" value={draft.ends} onChange={e => onChange({ ends: e.target.value as AppointmentDraft['ends'] })}>
          <option value="never">Nunca</option><option value="on">Em uma data</option><option value="after">Após um número de vezes</option></select>
        {draft.ends === 'on' && <input type="date" className="auto" aria-label="Data final" required min={draft.date} value={draft.until} onChange={e => onChange({ until: e.target.value })} />}
        {draft.ends === 'after' && <><input type="number" className="short" aria-label="Número de vezes" required min={1} max={365} value={draft.count || ''} onChange={e => onChange({ count: +e.target.value })} /><span>vezes</span></>}</div>
    </fieldset>}

    {draft.kind === 'commitment' && <div className="row"><span className="mut">Cor</span><ColorDots value={draft.color} onPick={color => onChange({ color })} /></div>}
    <details className="more"><summary>Local, lembrete e descrição</summary>
      <DetailFields value={draft.details} onChange={patch => onChange({ details: { ...draft.details, ...patch } })} /></details>
    <p><button disabled={pending}>{pending ? 'Salvando…' : 'Agendar'}</button></p>
  </form>
}
