import { useEffect } from 'react'
import { canMarkDone, STATUS_META, type Appointment, type Status } from '../lib/types'
import ColorDots from './ColorDots'

const WIDTH = 270, HEIGHT = 220

export default function EventMenu({ event, x, y, onStatus, onColor, onClose }: {
  event: Appointment; x: number; y: number; onStatus: (status: Status) => void; onColor: (color: string) => void; onClose: () => void }) {
  useEffect(() => {
    const closeOutside = (e: Event) => { if (!(e.target as Element).closest?.('.event-menu')) onClose() }
    const closeOnEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('pointerdown', closeOutside); document.addEventListener('keydown', closeOnEscape); window.addEventListener('scroll', onClose, true)
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeOnEscape); window.removeEventListener('scroll', onClose, true) }
  }, [onClose])
  const position = { left: Math.max(8, Math.min(x, window.innerWidth - WIDTH)), top: Math.max(8, Math.min(y, window.innerHeight - HEIGHT)) }
  return <div className="event-menu" style={position}>
    {event.patient_id ? (Object.keys(STATUS_META) as Status[]).map(s => <button key={s} disabled={s === 'confirmed' && !canMarkDone(event)}
      title={s === 'confirmed' && !canMarkDone(event) ? 'Disponível a partir do horário da sessão' : undefined} aria-pressed={event.status === s} onClick={() => onStatus(s)}>
      <span className="dot" style={{ background: STATUS_META[s].color }} />{STATUS_META[s].label}</button>)
      : <ColorDots value={event.color} onPick={onColor} />}
  </div>
}
