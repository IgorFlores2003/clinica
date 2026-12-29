import { addMinutes, format } from 'date-fns'
import type { RecurrenceRule } from './recurrence'
import { COMMITMENT_COLORS, type AppointmentDetails, type Frequency } from './types'

export interface AppointmentDraft {
  kind: 'session' | 'commitment'; patient_id: string; title: string; color: string
  date: string; time: string; duration: number
  freq: Frequency; until: string; ends: 'never' | 'on' | 'after'; count: number; rule: RecurrenceRule
  details: AppointmentDetails
}
export const emptyDraft: AppointmentDraft = {
  kind: 'session', patient_id: '', title: '', color: COMMITMENT_COLORS[0].color, date: '', time: '', duration: 50,
  freq: 'weekly', until: '', ends: 'never', count: 10, rule: { interval: 1, unit: 'week', weekdays: [], monthlyBy: 'date' },
  details: { location: null, description: null, reminder_min: null },
}

const DAY_MIN = 24 * 60
const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m }
export const endTime = (time: string, duration: number) => time && format(addMinutes(new Date(`2000-01-01T${time}`), duration), 'HH:mm')
/** Fim antes do início significa que termina no dia seguinte. */
export const durationUntil = (time: string, end: string) => (minutes(end) - minutes(time) + DAY_MIN) % DAY_MIN || DAY_MIN
export const isNextDay = (time: string, duration: number) => !!time && minutes(time) + duration >= DAY_MIN
