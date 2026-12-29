
export type Status = 'scheduled' | 'confirmed' | 'no_show' | 'cancelled'
export type Frequency = 'none' | 'weekly' | 'biweekly' | 'monthly' | 'custom'
export interface Patient {
  id: string; full_name: string; birth_date: string; cpf: string; rg: string | null
  address: string; email: string; phone: string
  emergency_name: string; emergency_relation: string; emergency_phone: string
  session_price: number; cancel_price: number; active: boolean
}
export interface AppointmentDetails { location: string | null; description: string | null; reminder_min: number | null }
export interface Appointment extends AppointmentDetails {
  id: string; patient_id: string | null; title: string | null; color: string | null; series_id: string | null
  start_at: string; end_at: string; status: Status; price: number | null; paid: boolean; meet_url: string | null; attendees: string[]
  patients?: { full_name: string }
}
export interface Expense {
  id: string; description: string; amount: number; due_date: string
  recurring: 'none' | 'monthly' | 'yearly'; paid: boolean
}
export const STATUS_META: Record<Status, { label: string; color: string; ink: string }> = {
  scheduled: { label: 'Agendada', color: '#1a73e8', ink: '#ffffff' },
  confirmed: { label: 'Realizada', color: '#15843c', ink: '#ffffff' },
  no_show: { label: 'Falta sem aviso (cobra)', color: '#ffb300', ink: '#38241d' },
  cancelled: { label: 'Cancelada (sem cobrança)', color: '#d93025', ink: '#ffffff' },
}
export const COMMITMENT_COLORS = [
  { label: 'Roxo', color: '#8430ce' }, { label: 'Rosa', color: '#d01884' }, { label: 'Turquesa', color: '#00838f' }, { label: 'Cinza', color: '#5f6368' },
]
export const eventTitle = (a: Pick<Appointment, 'title' | 'patients'>) => a.patients?.full_name ?? a.title ?? ''
export const eventColor = (a: Appointment) => a.patient_id ? STATUS_META[a.status].color : a.color ?? COMMITMENT_COLORS[0].color
export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
