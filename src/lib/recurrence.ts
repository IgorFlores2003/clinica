import { addDays, addMonths, addYears, getDaysInMonth } from 'date-fns'
import type { Frequency } from './types'

export interface RecurrenceRule { interval: number; unit: 'day' | 'week' | 'month' | 'year'; weekdays: number[]; monthlyBy: 'date' | 'weekday' }

const preset = (interval: number, unit: RecurrenceRule['unit']): RecurrenceRule => ({ interval, unit, weekdays: [], monthlyBy: 'date' })
const PRESETS = { weekly: preset(1, 'week'), biweekly: preset(2, 'week'), monthly: preset(1, 'month') }
const MAX_PERIODS = 5000

/** Posição do dia da semana no mês; a quinta vira "última", porque nem todo mês tem cinco. */
export const weekdayPosition = (d: Date) => Math.ceil(d.getDate() / 7)

function sameWeekdayInMonth(start: Date, month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1, start.getHours(), start.getMinutes())
  const firstMatch = 1 + (start.getDay() - first.getDay() + 7) % 7
  const day = firstMatch + (weekdayPosition(start) - 1) * 7
  return addDays(first, (day > getDaysInMonth(first) ? day - 7 : day) - 1)
}

function datesInPeriod(start: Date, rule: RecurrenceRule, period: number): Date[] {
  const step = rule.interval * period
  if (rule.unit === 'day') return [addDays(start, step)]
  if (rule.unit === 'year') return [addYears(start, step)]
  if (rule.unit === 'month') return [rule.monthlyBy === 'weekday' ? sameWeekdayInMonth(start, addMonths(start, step)) : addMonths(start, step)]
  const weekdays = rule.weekdays.length ? [...rule.weekdays].sort() : [start.getDay()]
  return weekdays.map(w => addDays(start, 7 * step + w - start.getDay()))
}

/** Datas de início de cada ocorrência, até `until` ou `count`; sem limite, gera 1 ano. */
export function occurrences(start: Date, freq: Frequency, { until, count, rule }: { until?: Date; count?: number; rule?: RecurrenceRule | null } = {}): Date[] {
  if (freq === 'none') return [start]
  const active = freq === 'custom' ? rule : PRESETS[freq]
  if (!active) return []
  const limit = until ?? (count ? undefined : addMonths(start, 12))
  const out: Date[] = []
  for (let period = 0; period < MAX_PERIODS; period++) {
    for (const d of datesInPeriod(start, active, period)) {
      if (d < start) continue
      if (limit && d > limit) return out
      out.push(d)
      if (out.length === count) return out
    }
  }
  return out
}
