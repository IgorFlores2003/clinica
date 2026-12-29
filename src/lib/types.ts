export type Status = 'scheduled' | 'confirmed' | 'no_show' | 'cancelled'
export type Frequency = 'none' | 'weekly' | 'biweekly' | 'monthly'
export interface Patient {
  id: string; full_name: string; birth_date: string; cpf: string; rg: string | null
  address: string; email: string; phone: string
  emergency_name: string; emergency_relation: string; emergency_phone: string
  session_price: number; cancel_price: number; active: boolean
}
export interface Appointment {
  id: string; patient_id: string; series_id: string | null
  start_at: string; end_at: string; status: Status; price: number | null; paid: boolean
  patients?: { full_name: string }
}
export interface Expense {
  id: string; description: string; amount: number; due_date: string
  recurring: 'none' | 'monthly' | 'yearly'; paid: boolean
}
export const STATUS_META: Record<Status, { label: string; color: string }> = {
  scheduled: { label: 'Agendada', color: '#725740' },
  confirmed: { label: 'Confirmada', color: '#55744a' },
  no_show: { label: 'Falta sem aviso (cobra)', color: '#a87216' },
  cancelled: { label: 'Cancelada (sem cobrança)', color: '#857a72' },
}
export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
