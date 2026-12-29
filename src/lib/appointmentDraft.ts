import type { RecurrenceRule } from './recurrence'
import { COMMITMENT_COLORS, type Frequency } from './types'

export interface AppointmentDraft {
  kind: 'session' | 'commitment'; patient_id: string; title: string; color: string
  date: string; time: string; duration: number
  freq: Frequency; until: string; ends: 'never' | 'on' | 'after'; count: number; rule: RecurrenceRule
}
export const emptyDraft: AppointmentDraft = {
  kind: 'session', patient_id: '', title: '', color: COMMITMENT_COLORS[0].color, date: '', time: '', duration: 50,
  freq: 'weekly', until: '', ends: 'never', count: 10, rule: { interval: 1, unit: 'week', weekdays: [], monthlyBy: 'date' },
}
