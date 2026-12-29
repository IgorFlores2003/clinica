import model from './anamnesis.json'

export interface Term { term: string; definition: string; example: string }
export interface AnamnesisField { id: string; label: string; use: string; ask: string; help: string; example?: string; states?: string[]; sources?: string[]; terms?: Term[] }
export interface AnamnesisSection { id: string; group: string; title: string; guide: string; repeats?: string; fields: AnamnesisField[] }
export interface Answer { text?: string; state?: string; source?: string }
export interface AnswerRow { id: string; answers: Record<string, Answer> }
export interface AnamnesisData { version: 1; rows: Record<string, AnswerRow[]>; notes: string }

export const SECTIONS: AnamnesisSection[] = model.sections
export const USAGE = model.usage
export const REFERENCES = model.references

export const newRow = (): AnswerRow => ({ id: crypto.randomUUID(), answers: {} })
export const isFilled = (a?: Answer) => !!(a?.text?.trim() || a?.state || a?.source)
export const countFilled = (data: AnamnesisData, s: AnamnesisSection) => (data.rows[s.id] ?? []).reduce((n, r) => n + s.fields.filter(f => isFilled(r.answers[f.id])).length, 0)

/** Anamneses antigas eram um texto livre: viram as anotações, sem perder nada. */
export function parseAnamnesis(content: string): AnamnesisData | null {
  if (!content.startsWith('{')) return { version: 1, rows: {}, notes: content }
  try { const data = JSON.parse(content); return data.version === 1 ? data : null } catch { return null }
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export function searchFields(text: string) {
  const wanted = normalize(text.trim())
  if (wanted.length < 2) return []
  const has = (...parts: string[]) => normalize(parts.join(' ')).includes(wanted)
  return SECTIONS.flatMap(section => section.fields.flatMap(field => {
    const term = field.terms?.find(t => has(t.term)) ?? field.terms?.find(t => has(t.definition))
    const rank = has(field.label) || (term && has(term.term)) ? 0 : 1
    return term || has(field.label, field.ask, field.help) ? [{ section, field, term, rank }] : []
  })).sort((a, b) => a.rank - b.rank)
}
