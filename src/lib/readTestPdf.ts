import { supabase } from './supabase'

export const MAX_PDF_MB = 4

export interface TestForm { name: string; description: string; questions: string; options: string; reverse: string; ranges: string; subscales: string }
export interface ScannedTest {
  name: string; instructions: string; questions: string[]; options: { label: string; value: number }[]; reverse_items: number[]
  subscales: { name: string; items: number[] }[]; ranges: { min: number; max: number; label: string }[]; warnings: string[] }

const MESSAGES: Record<string, string> = {
  not_configured: 'A leitura de PDF ainda não foi ativada. Por enquanto, preencha os campos à mão.',
  unauthorized: 'Seu acesso expirou. Entre de novo e tente outra vez.', mfa_required: 'Seu acesso expirou. Entre de novo e tente outra vez.',
  too_large: `O PDF precisa ter até ${MAX_PDF_MB} MB.`, not_pdf: 'Esse arquivo não é um PDF.',
  unreadable: 'Não foi possível ler esse PDF. Confira se ele abre normalmente e não tem senha.',
  quota: 'O limite de uso da inteligência artificial foi atingido. Tente de novo mais tarde.',
  bad_key: 'A chave da inteligência artificial não foi aceita. Confira a chave na Vercel.',
  not_scale: 'Esse PDF não parece ser um teste ou escala em branco.',
}

export async function readTestPdf(file: File): Promise<ScannedTest> {
  if (file.size > MAX_PDF_MB * 1024 * 1024) throw new Error(MESSAGES.too_large)
  const { data: { session } } = await supabase.auth.getSession()
  const response = await fetch('/api/read-test', { method: 'POST', body: file, headers: { 'Content-Type': 'application/pdf', Authorization: `Bearer ${session?.access_token}` } })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(MESSAGES[body.error] ?? 'A leitura falhou. Tente de novo em alguns minutos.')
  return body
}

// O formulário separa os campos por linha, "=" e ":", então eles não podem aparecer dentro de um texto.
const clean = (text: string, separator = '') => text.replaceAll(separator || '\n', ' ').replace(/\s+/g, ' ').trim()

export const toTestForm = (t: ScannedTest): TestForm => ({
  name: clean(t.name), description: clean(t.instructions), questions: t.questions.map(q => clean(q)).join('\n'),
  options: t.options.map(o => `${clean(o.label, '=')}=${o.value}`).join('\n'), reverse: t.reverse_items.join(', '),
  ranges: t.ranges.map(r => `${r.min}-${r.max}: ${clean(r.label)}`).join('\n'),
  subscales: t.subscales.map(s => `${clean(s.name, ':')}: ${s.items.join(', ')}`).join('\n'),
})
