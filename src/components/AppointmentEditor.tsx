import { useState, type FormEvent } from 'react'
import { addMinutes, differenceInMinutes, format } from 'date-fns'
import { durationUntil, endTime, isNextDay } from '../lib/appointmentDraft'
import type { Appointment, AppointmentDetails, Patient } from '../lib/types'
import DetailFields from './DetailFields'

export type AppointmentPatch = Partial<Pick<Appointment, 'patient_id' | 'status' | 'title' | 'start_at' | 'end_at' | 'meet_url' | 'attendees'> & AppointmentDetails>

const parseEmails = (text: string) => [...new Set(text.toLowerCase().split(',').map(e => e.trim()).filter(Boolean))].sort()

export default function AppointmentEditor({ item, patients, googleConnected, pending, message, onSave }: {
  item: Appointment; patients: Patient[]; googleConnected: boolean; pending: boolean; message: string; onSave: (patch: AppointmentPatch, scope: 'one' | 'next') => void }) {
  const start = new Date(item.start_at)
  const [patientId, setPatientId] = useState(item.patient_id)
  const patientChanged = patientId !== item.patient_id
  const patientEmail = patients.find(p => p.id === patientId)?.email.trim().toLowerCase()
  const [title, setTitle] = useState(item.title ?? '')
  const [date, setDate] = useState(format(start, 'yyyy-MM-dd')); const [time, setTime] = useState(format(start, 'HH:mm'))
  const [duration, setDuration] = useState(differenceInMinutes(new Date(item.end_at), start))
  const [details, setDetails] = useState<AppointmentDetails>({ location: item.location, description: item.description, reminder_min: item.reminder_min })
  const [guests, setGuests] = useState(item.attendees.join(', '))
  const emails = parseEmails(guests)
  const waitingMeet = item.meet_url?.startsWith('pending-')

  function changePatient(id: string) {
    setPatientId(id)
    setGuests(id === item.patient_id ? item.attendees.join(', ') : '')
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const scope = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'next' ? 'next' : 'one'
    const from = new Date(`${date}T${time}`); const to = addMinutes(from, duration)
    // Só o que mudou: ao salvar "as próximas", o resto de cada sessão fica como está.
    const patch: AppointmentPatch = {}
    if (+from !== +start || +to !== +new Date(item.end_at)) { patch.start_at = from.toISOString(); patch.end_at = to.toISOString() }
    if (!item.patient_id && title.trim() !== item.title) patch.title = title.trim()
    if (details.location !== item.location) patch.location = details.location
    if (details.description !== item.description) patch.description = details.description
    if (details.reminder_min !== item.reminder_min) patch.reminder_min = details.reminder_min
    if (emails.join() !== item.attendees.join()) patch.attendees = emails
    // Reenviar a situação faz o banco recalcular o valor. O link antigo sai porque o paciente anterior o conhece.
    if (patientChanged) Object.assign(patch, { patient_id: patientId, status: item.status, ...(item.meet_url && { meet_url: null }) })
    onSave(patch, scope)
  }

  return <form className="editor-form" onSubmit={submit}>
    <div className="grid">
      {item.patient_id && <div><label htmlFor="edit-patient">Paciente</label><select id="edit-patient" value={patientId!} onChange={e => changePatient(e.target.value)}>
        {patients.filter(p => p.active || p.id === item.patient_id).map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></div>}
      {!item.patient_id && <div><label htmlFor="edit-title">Título</label><input id="edit-title" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} /></div>}
      <div><label htmlFor="edit-date">Data</label><input id="edit-date" type="date" required value={date} onChange={e => setDate(e.target.value)} /></div>
      <div><label htmlFor="edit-start">Início</label><input id="edit-start" type="time" required value={time} onChange={e => setTime(e.target.value)} /></div>
      <div><label htmlFor="edit-end">Fim{isNextDay(time, duration) && ' (no dia seguinte)'}</label>
        <input id="edit-end" type="time" required disabled={!time} value={endTime(time, duration)} onChange={e => e.target.value && setDuration(durationUntil(time, e.target.value))} /></div>
    </div>
    {patientChanged && <p className="mut hint" role="status">Ao salvar, os convidados e o link do Meet do paciente anterior saem da sessão, e o valor passa a ser o do novo paciente. Confira se a descrição ainda serve.</p>}
    <DetailFields value={details} onChange={patch => setDetails(d => ({ ...d, ...patch }))} />
    <label htmlFor="guests">Participantes (e-mail)</label>
    <div className="row"><input id="guests" type="email" multiple style={{ flex: 1 }} placeholder="Separe os e-mails com vírgula" value={guests} onChange={e => setGuests(e.target.value)} />
      {patientEmail && !emails.includes(patientEmail) && <button type="button" className="ghost" onClick={() => setGuests([...emails, patientEmail].join(', '))}>Incluir paciente</button>}</div>
    <p className="mut hint">Ao salvar, o Google manda um convite por e-mail com o nome, o horário, o local, a descrição e o link da sessão. Mudanças e cancelamento também são avisados.{item.series_id && ' Os participantes valem só para esta sessão.'}</p>
    <div className="row meet"><span className="mut">Videochamada</span>
      {waitingMeet ? <span role="status">Criando link do Google Meet…</span>
        : item.meet_url ? <><a href={item.meet_url} target="_blank" rel="noopener noreferrer">{item.meet_url.replace('https://', '')}</a>
          <button type="button" className="link" onClick={() => navigator.clipboard.writeText(item.meet_url!)}>copiar</button>
          <button type="button" className="link" disabled={pending} onClick={() => confirm('Remover a videochamada? O link deixa de valer.') && onSave({ meet_url: null }, 'one')}>remover</button></>
        : googleConnected ? <button type="button" className="ghost" disabled={pending} onClick={() => onSave({ meet_url: `pending-${crypto.randomUUID()}` }, 'one')}>Criar link do Google Meet</button>
        : <span className="mut">conecte o Google Agenda para criar um link do Meet</span>}</div>
    <p className="row"><button value="one" disabled={pending}>{pending ? 'Salvando…' : item.series_id ? 'Salvar só esta' : 'Salvar'}</button>
      {item.series_id && <button value="next" className="ghost" disabled={pending}>Salvar esta e as próximas</button>}
      <span className="mut" role="status">{message}</span></p>
  </form>
}
