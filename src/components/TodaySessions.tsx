import { Link } from 'react-router-dom'
import { canMarkDone, eventColor, STATUS_META, type Appointment, type Status } from '../lib/types'

const time = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export default function TodaySessions({ sessions, onStatus }: { sessions: Appointment[]; onStatus: (id: string, status: Status) => void }) {
  return <section className="card"><h3 className="card-title">Hoje</h3>
    {!sessions.length && <p className="mut">Nada marcado para hoje.</p>}
    {sessions.map(s => <div key={s.id} className="today-row" style={{ borderColor: eventColor(s) }}>
      <b>{time(s.start_at)}</b>
      {s.patient_id ? <><Link to={`/pacientes/${s.patient_id}?aba=Notas`}>{s.patients?.full_name}</Link>
        <select aria-label={`Situação da sessão de ${s.patients?.full_name}`} value={s.status} onChange={e => onStatus(s.id, e.target.value as Status)}>
          {Object.entries(STATUS_META).map(([value, m]) => <option key={value} value={value} disabled={value === 'confirmed' && !canMarkDone(s)}>{m.label}</option>)}</select></>
        : <span>{s.title}</span>}
    </div>)}
  </section>
}
