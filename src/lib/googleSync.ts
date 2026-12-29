import { useQuery, useQueryClient } from '@tanstack/react-query'
import { subYears } from 'date-fns'
import { supabase } from './supabase'
import type { Appointment, Status } from './types'
import { CALENDAR_API, EVENT_PREFIX, fetchAll, googleRequest, REFRESH_MS, useGoogleToken, type GoogleItem } from './googleCalendar'

const EVENTS_URL = `${CALENDAR_API}/calendars/primary/events`
// Começa com 'appts' de propósito: toda mudança na agenda do site já dispara uma sincronização.
const SYNC_KEY = ['appts', 'google-sync']
const DELETED = 'deleted'
const MAX_DELETIONS = 5
const PAGE = 1000

// O nome do paciente nunca vai para o Google.
const SESSION: Record<Status, { title: string; colorId: string }> = {
  scheduled: { title: 'Sessão', colorId: '9' }, confirmed: { title: 'Sessão realizada', colorId: '10' },
  no_show: { title: 'Sessão (falta)', colorId: '5' }, cancelled: { title: 'Sessão cancelada', colorId: '11' },
}
const COMMITMENT_COLOR_IDS: Record<string, string> = { '#8430ce': '3', '#d01884': '4', '#00838f': '7', '#5f6368': '8' }

type Item = Pick<Appointment, 'id' | 'patient_id' | 'title' | 'color' | 'start_at' | 'end_at' | 'status'>
type Event = GoogleItem & { status: string }
export type Action = 'none' | 'record' | 'push' | 'pull' | 'removed'

const eventId = (id: string) => EVENT_PREFIX + id.replaceAll('-', '')
const appointmentId = (id: string) => id.slice(EVENT_PREFIX.length).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
const snapshot = (start: string, end: string, title: string) => JSON.stringify([start, end].map(d => new Date(d).toISOString().slice(0, 19)).concat(title))
const itemTitle = (a: Item) => a.patient_id ? SESSION[a.status].title : a.title!
const itemState = (a: Item) => snapshot(a.start_at, a.end_at, itemTitle(a))
const eventState = (e: Event) => e.start.dateTime && e.end.dateTime ? snapshot(e.start.dateTime, e.end.dateTime, e.summary ?? '') : 'all-day'

/** Compara site, Google e a última sincronização. Se os dois lados mudaram, vale o site. */
export function decide(item: Item, event: Event | null, last: string | undefined): Action {
  const site = itemState(item)
  if (last === DELETED) return item.status === 'cancelled' ? 'none' : 'push'
  if (!event) return 'push'
  if (event.status === 'cancelled') return last === site && ['scheduled', 'cancelled'].includes(item.status) ? 'removed' : 'push'
  const google = eventState(event)
  if (google === site) return last === site ? 'none' : 'record'
  return last === site && google !== 'all-day' ? 'pull' : 'push'
}

async function push(token: string, item: Item, exists: boolean): Promise<void> {
  const body = { status: 'confirmed', summary: itemTitle(item), start: { dateTime: item.start_at, date: null }, end: { dateTime: item.end_at, date: null }, visibility: 'private',
    colorId: item.patient_id ? SESSION[item.status].colorId : COMMITMENT_COLOR_IDS[item.color ?? ''] ?? '3', extendedProperties: { private: { clinica: '1' } } }
  const response = exists ? await googleRequest(token, `${EVENTS_URL}/${eventId(item.id)}`, 'PATCH', body)
    : await googleRequest(token, EVENTS_URL, 'POST', { ...body, id: eventId(item.id) })
  if (!exists && response.status === 409) return push(token, item, true)
  if (!response.ok) throw new Error(`Google respondeu ${response.status}`)
}

/** Leva para o site a mudança feita no Google. Devolve o item como ficou, ou null se saiu do site. */
async function pull(item: Item, event: Event): Promise<Item | null> {
  const patch = event.status === 'cancelled' ? { status: 'cancelled' as const }
    : { start_at: event.start.dateTime!, end_at: event.end.dateTime!, ...(!item.patient_id && event.summary && { title: event.summary }) }
  const table = supabase.from('appointments')
  const { error } = event.status === 'cancelled' && !item.patient_id ? await table.delete().eq('id', item.id) : await table.update(patch).eq('id', item.id)
  if (error) throw error
  return event.status === 'cancelled' && !item.patient_id ? null : { ...item, ...patch }
}

const COLUMNS = 'id, patient_id, title, color, start_at, end_at, status'
async function loadPages<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1); if (error) throw error
    rows.push(...data as T[])
    if ((data as T[]).length < PAGE) return rows
  }
}
async function inBatches<T>(items: T[], size: number, run: (item: T) => Promise<void>) {
  let failures = 0
  for (let i = 0; i < items.length; i += size)
    failures += (await Promise.allSettled(items.slice(i, i + size).map(run))).filter(r => r.status === 'rejected').length
  return failures
}

export async function syncGoogle(token: string): Promise<{ changed: boolean; warning: string }> {
  const since = subYears(new Date(), 1).toISOString()
  const [items, states, events] = await Promise.all([
    loadPages<Item>((from, to) => supabase.from('appointments').select(COLUMNS).gte('start_at', since).order('id').range(from, to)),
    loadPages<{ appointment_id: string; state: string }>((from, to) => supabase.from('google_sync').select('appointment_id, state').order('appointment_id').range(from, to)),
    fetchAll<Event>(token, EVENTS_URL, { privateExtendedProperty: 'clinica=1', showDeleted: 'true', timeMin: since, maxResults: '2500', fields: 'nextPageToken,items(id,status,summary,start,end)' }),
  ])
  const last = new Map(states.map(s => [s.appointment_id, s.state])); const byId = new Map(events.map(e => [appointmentId(e.id), e]))

  // Evento sem item na lista: confirma no banco, um a um, antes de concluir que o item foi excluído no site.
  const known = new Set(items.map(i => i.id)); const orphans: string[] = []
  const unmatched = [...byId].filter(([id, e]) => !known.has(id) && e.status !== 'cancelled').map(([id]) => id)
  for (let i = 0; i < unmatched.length; i += 100) {
    const ids = unmatched.slice(i, i + 100)
    const { data, error } = await supabase.from('appointments').select(COLUMNS).in('id', ids); if (error) throw error
    items.push(...data as Item[])
    orphans.push(...ids.filter(id => !data.some(d => d.id === id)))
  }

  const saved: { appointment_id: string; state: string }[] = []; let changed = false; let failures = 0
  const planned: { item: Item; event: Event | null; action: Action }[] = []
  failures += await inBatches(items, 5, async item => {
    let event = byId.get(item.id) ?? null; const state = last.get(item.id)
    if (!event && state && state !== DELETED) {
      const response = await googleRequest(token, `${EVENTS_URL}/${eventId(item.id)}`)
      if (response.ok) event = await response.json()
      else if (response.status !== 404 && response.status !== 410) throw new Error(`Google respondeu ${response.status}`)
    }
    const action = decide(item, event, state)
    if (action !== 'none') planned.push({ item, event, action })
  })
  // As sessões mais próximas de hoje vão primeiro.
  const distance = ({ item }: { item: Item }) => Math.abs(Date.parse(item.start_at) - Date.now())
  planned.sort((a, b) => distance(a) - distance(b))
  const removed = planned.filter(p => p.action === 'removed').length
  const tooMany = removed > MAX_DELETIONS

  failures += await inBatches(planned.filter(p => !(tooMany && p.action === 'removed')), 3, async ({ item, event, action }) => {
    const record = (state: string) => { saved.push({ appointment_id: item.id, state }) }
    if (action === 'removed') { changed = true; if (await pull(item, event!)) record(DELETED); return }
    let current = item
    if (action === 'pull') {
      // O banco recusa, por exemplo, uma sessão realizada movida para o futuro: nesse caso o Google volta a ficar igual ao site.
      const moved = await pull(item, event!).catch((e: { code?: string }) => { if (e.code === 'P0001') return item; throw e })
      changed ||= moved !== item; current = moved!
    }
    if (action === 'push' || (action === 'pull' && itemState(current) !== eventState(event!))) await push(token, current, !!event)
    record(itemState(current))
  })
  failures += await inBatches(orphans, 5, async id => {
    const response = await googleRequest(token, `${EVENTS_URL}/${eventId(id)}`, 'DELETE')
    if (!response.ok && response.status !== 404 && response.status !== 410) throw new Error(`Google respondeu ${response.status}`)
  })
  for (let i = 0; i < saved.length; i += 500) { const { error } = await supabase.from('google_sync').upsert(saved.slice(i, i + 500), { onConflict: 'appointment_id' }); if (error) throw error }

  const warning = tooMany ? `${removed} itens foram apagados no Google de uma vez. Por segurança, o site não mudou. Para enviá-los de novo, desconecte e conecte o Google Agenda.`
    : failures ? `${failures === 1 ? 'Falta 1 item' : `Faltam ${failures} itens`} para sincronizar com o Google. O site continua sozinho em 2 minutos; pode usar normalmente.` : ''
  return { changed, warning }
}

/** Mantém a agenda do site e a do Google iguais enquanto o site estiver aberto. */
export function GoogleSync() {
  const { accessToken } = useGoogleToken(); const qc = useQueryClient()
  useQuery({ queryKey: SYNC_KEY, enabled: !!accessToken, staleTime: 0, gcTime: Infinity, retry: false, refetchInterval: REFRESH_MS, queryFn: async () => {
    const result = await navigator.locks.request('google-sync', () => syncGoogle(accessToken!))
    if (result.changed) qc.invalidateQueries({ queryKey: ['appts'], predicate: q => q.queryKey[1] !== SYNC_KEY[1] })
    return result
  } })
  return null
}

export function useSyncWarning() {
  const { data, error } = useQuery<{ changed: boolean; warning: string }>({ queryKey: SYNC_KEY, enabled: false })
  return error ? 'Não foi possível sincronizar com o Google Agenda. O site tenta de novo em 2 minutos.' : data?.warning
}
