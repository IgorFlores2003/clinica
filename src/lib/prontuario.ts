import DOMPurify from 'dompurify'

export type RecordEvent = 'sessao' | 'contato' | 'ausencia' | 'outro'
export interface SessionDoc {
  id: string; kind: 'note' | 'prontuario' | 'rascunho'; session_date: string; created_at: string; amends: string | null; event: RecordEvent; session_number: number | null; html: string }
export type Fields = Record<string, string>
interface FieldInfo { id: string; label: string; help: string; example: string; extra?: boolean }

export const EVENTS: Record<RecordEvent, string> = { sessao: 'Sessão', contato: 'Contato', ausencia: 'Falta ou ausência', outro: 'Outro registro' }
export const LOCK_MS = 24 * 3600 * 1000

/** Na ordem em que aparecem na folha. Os títulos ficam salvos com o texto: mudar um deles exige aceitar também o antigo. */
export const FIELDS: FieldInfo[] = [
  { id: 'resumo', label: 'Resumo da sessão', help: 'Contexto, atualização e acontecimentos relevantes desde o último encontro. Não repita aqui o que vai nos outros campos.', example: 'Paciente relata que retomou as atividades de trabalho nesta semana e descreve cansaço ao fim do dia.' },
  { id: 'demanda', label: 'Demanda / queixa', help: 'Foco ou dificuldade específica trabalhada neste encontro.', example: 'Refere dificuldade para dormir e a associa a preocupações com o trabalho.' },
  { id: 'observacoes', label: 'Observações clínicas', help: 'Somente o que você observou. O que a pessoa contou vai no resumo ou na demanda.', example: 'Apresentou-se comunicativa e manteve o foco durante o encontro.', extra: true },
  { id: 'intervencoes', label: 'Intervenções', help: 'O que você efetivamente realizou no encontro.', example: 'Foram investigados os pensamentos presentes ao deitar e revisado o registro da semana.' },
  { id: 'resposta', label: 'Resposta e evolução', help: 'Mudanças, dificuldades e resposta ao trabalho, com a origem da informação.', example: 'Relata que conseguiu identificar dois pensamentos e considerou o exercício útil.', extra: true },
  { id: 'risco', label: 'Risco, intercorrências e medidas adotadas', help: 'Fatos relevantes para a segurança e o que foi feito. Se não foi investigado, não escreva que não há risco.', example: 'Relatou mal-estar durante o atendimento. O encontro foi interrompido e retomado após dez minutos.', extra: true },
  { id: 'plano', label: 'Plano de ação e condutas', help: 'Atividades, orientações e próximos passos combinados.', example: 'Combinado preencher o diário de sono até o próximo encontro.', extra: true },
  { id: 'encaminhamentos', label: 'Encaminhamentos', help: 'Indicação a outro profissional ou serviço e em que etapa está. Tarefa de casa vai no plano de ação.', example: 'Orientada a agendar avaliação médica. Ainda não realizada.' },
]
export const AMENDMENT_FIELDS: FieldInfo[] = [
  { id: 'motivo', label: 'Motivo do adendo', help: 'Por que o registro precisa ser complementado ou corrigido.', example: 'Informação omitida no registro original.' },
  { id: 'complemento', label: 'Complemento ou correção', help: 'O texto original continua como está. Escreva aqui o que deve ser acrescentado ou lido no lugar.', example: 'Onde se lê "duas semanas", leia-se "dois meses".' },
]

const escape = (text: string) => text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))
export const isFilled = (fields: Fields) => Object.values(fields).some(text => text.trim())

export const fieldsToHtml = (fields: Fields, infos: FieldInfo[]) => infos.filter(f => fields[f.id]?.trim()).map(f =>
  `<h3>${f.label}</h3>${fields[f.id].trim().split(/\n{2,}/).map(p => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`).join('')}`).join('')

/** Devolve null quando o texto não veio destes campos: aí ele é editado inteiro, sem adivinhar onde cada parte começa. */
export function htmlToFields(html: string, infos: FieldInfo[]): Fields | null {
  const fields: Fields = {}; let current = ''
  for (const node of new DOMParser().parseFromString(html, 'text/html').body.childNodes) {
    if (node.nodeName === 'H3') {
      const info = infos.find(f => f.label === node.textContent)
      if (!info || info.id in fields) return null
      current = info.id; fields[current] = ''
    } else if (node.nodeName === 'P' && current && [...node.childNodes].every(n => n.nodeName === '#text' || n.nodeName === 'BR')) {
      const text = [...node.childNodes].map(n => n.nodeName === 'BR' ? '\n' : n.textContent).join('')
      fields[current] += (fields[current] && '\n\n') + text
    } else return null
  }
  return fields
}

/** Para ler e imprimir: limpa o HTML e tira os títulos que não têm texto embaixo. O que está salvo não muda. */
export function readableHtml(html: string) {
  const { body } = new DOMParser().parseFromString(DOMPurify.sanitize(html), 'text/html')
  for (const heading of body.querySelectorAll('h3')) {
    const under: ChildNode[] = []
    for (let next = heading.nextSibling; next && next.nodeName !== 'H3'; next = next.nextSibling) under.push(next)
    if (under.every(n => !n.textContent?.trim())) [heading, ...under].forEach(n => n.remove())
  }
  return body.innerHTML
}

/** Falta e contato não são sessão: o título do resumo muda só na leitura. */
export const summaryLabel = (event: RecordEvent) => event === 'sessao' ? FIELDS[0].label : 'Resumo'
export const recordHtml = (d: SessionDoc) => readableHtml(d.html).replace(`<h3>${FIELDS[0].label}</h3>`, `<h3>${summaryLabel(d.event)}</h3>`)

export const htmlToText = (html: string) => {
  const { body } = new DOMParser().parseFromString(DOMPurify.sanitize(html), 'text/html')
  body.querySelectorAll('br').forEach(br => br.replaceWith('\n'))
  body.querySelectorAll('p,div,li,h1,h2,h3').forEach(block => block.append('\n'))
  return (body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()
}

export const brDay = (date: string) => date.split('-').reverse().join('/')
export function docTitle(d: SessionDoc) {
  if (d.amends) return `Adendo de ${new Date(d.created_at).toLocaleDateString('pt-BR')}`
  if (d.event !== 'sessao') return `${EVENTS[d.event]} • ${brDay(d.session_date)}`
  return d.session_number ? `Sessão nº ${String(d.session_number).padStart(3, '0')} • ${brDay(d.session_date)}` : `Sessão de ${brDay(d.session_date)}`
}
export const nextNumber = (docs: SessionDoc[]) => Math.max(0, ...docs.filter(d => d.kind === 'prontuario').map(d => d.session_number ?? 0)) + 1

/** Cada adendo logo depois do registro a que se refere. */
export function withAmendments(docs: SessionDoc[], newestFirst = false) {
  const byDate = (a: SessionDoc, b: SessionDoc) => a.session_date.localeCompare(b.session_date) || a.created_at.localeCompare(b.created_at)
  const originals = docs.filter(d => !d.amends).sort(byDate)
  const amendmentsOf = (id: string): SessionDoc[] => docs.filter(d => d.amends === id).sort((a, b) => a.created_at.localeCompare(b.created_at)).flatMap(d => [d, ...amendmentsOf(d.id)])
  return (newestFirst ? originals.reverse() : originals).flatMap(d => [d, ...amendmentsOf(d.id)])
}

/** O registro original com todos os adendos, a partir de qualquer um deles. */
export function wholeRecord(docs: SessionDoc[], doc: SessionDoc): SessionDoc[] {
  const original = docs.find(d => d.id === doc.amends)
  if (original) return wholeRecord(docs, original)
  const amendmentsOf = (id: string): SessionDoc[] => docs.filter(d => d.amends === id).flatMap(d => [d, ...amendmentsOf(d.id)])
  return [doc, ...amendmentsOf(doc.id)]
}
