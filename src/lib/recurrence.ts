import { addDays, addMonths } from 'date-fns'
import type { Frequency } from './types'

/** Gera as datas de início de cada ocorrência (até `until`, máx. 1 ano se vazio). */
export function occurrences(start: Date, freq: Frequency, until?: Date): Date[] {
  if (freq === 'none') return [start]
  const limit = until ?? addMonths(start, 12)
  const out: Date[] = []
  for (let i = 0, d = start; d <= limit && i < 400; i++) {
    out.push(d)
    d = freq === 'weekly' ? addDays(start, 7 * (i + 1))
      : freq === 'biweekly' ? addDays(start, 14 * (i + 1))
      : addMonths(start, i + 1)
  }
  return out
}
