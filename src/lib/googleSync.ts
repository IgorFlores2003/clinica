import { useQuery, useQueryClient } from '@tanstack/react-query'
import { subYears } from 'date-fns'
import { supabase } from './supabase'
import { eventTitle, type Appointment, type Status } from './types'
import { CALENDAR_API, EVENT_PREFIX, EVENTS_KEY, fetchAll, googleRequest, REFRESH_MS, useGoogleToken, type GoogleItem } from './googleCalendar'

const EVENTS_URL = `${CALENDAR_API}/calendars/primary/events`
// Começa com 'appts' de propósito: toda mudança na agenda do site já dispara uma sincronização.
const SYNC_KEY = ['appts', 'google-sync']
const DELETED = 'deleted'
const MAX_DELETIONS = 5
const PAGE = 1000
const SLICE = 9

// Cores do Google mais próximas das cores do site.
const STATUS_COLOR_IDS: Record<Status, string> = { scheduled: '9', confirmed: '10', no_show: '5', cancelled: '11' }
const COMMITMENT_COLOR_IDS: Record<string, string> = { '#8430ce': '3', '#d01884': '4', '#00838f': '7', '#5f6368': '8' }

type Item = Pick<Appointment, 'id' | 'patient_id' | 'title' | 'color' | 'start_at' | 'end_at' | 'status' | 'patients' | 'location' | 'description' | 'reminder_min' | 'meet_url' | 'attendees'>
interface Guest { email?: string; self?: boolean; resource?: boolean }
type Event = GoogleItem & { status: string; colorId?: string; location?: string; description?: string; hangoutLink?: string; attendees?: Guest[]
  conferenceData?: { createRequest?: { status?: { statusCode: string } } }
  reminders?: { useDefault: boolean; overrides?: { method: string; minutes: number }[] } }
type Details = Pick<Item, 'location' | 'description' | 'reminder_min' | 'meet_url' | 'attendees'>
export type Action = 'none' | 'record' | 'push' | 'pull' | 'removed'

const eventId = (id: string) => EVENT_PREFIX + id.replaceAll('-', '')
const appointmentId = (id: string) => id.slice(EVENT_PREFIX.length).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
const snapshot = (start: string, end: string, title: string, colorId: string, d: Details) =>
  JSON.stringify([...[start, end].map(date => new Date(date).toISOString().slice(0, 19)), title, colorId, d.location, d.description, d.reminder_min, d.meet_url, ...(d.attendees.length ? [d.attendees] : [])])
const STATE_FIELDS = 8

// A própria psicóloga e salas não contam como participantes.
const isGuest = (g: Guest) => !!g.email && !g.self && !g.resource
// Sessão cancelada fica sem convidados no Google, que os avisa do cancelamento. O site guarda a lista.
const invited = (a: Item) => a.status === 'cancelled' ? [] : a.attendees

/** O Google devolve a descrição em HTML quando ela é editada por lá. */
const toPlainText = (html: string) => /<\w|&\w+;/.test(html)
  ? new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n'), 'text/html').body.textContent!.trim() : html.trim()
const eventDetails = (e: Event): Details => ({ location: e.location?.trim().slice(0, 300) || null, description: toPlainText(e.description ?? '').slice(0, 4000) || null,
  reminder_min: !e.reminders || e.reminders.useDefault ? null : e.reminders.overrides?.[0]?.minutes ?? -1, meet_url: e.hangoutLink ?? null,
  attendees: (e.attendees ?? []).filter(isGuest).map(g => g.email!.toLowerCase()).sort() })
const itemColor = (a: Item) => a.patient_id ? STATUS_COLOR_IDS[a.status] : COMMITMENT_COLOR_IDS[a.color ?? ''] ?? '3'
const itemState = (a: Item) => snapshot(a.start_at, a.end_at, eventTitle(a), itemColor(a), { ...a, attendees: invited(a) })
const eventState = (e: Event) => e.start.dateTime && e.end.dateTime ? snapshot(e.start.dateTime, e.end.dateTime, e.summary ?? '', e.colorId ?? '', eventDetails(e)) : 'all-day'

const eventDetailsOf = ({ location, description, reminder_min, meet_url, attendees }: Details): Details => ({ location, description, reminder_min, meet_url, attendees })
function adoptDetails(item: Item, event: Event): Item {
  const google = eventDetails(event)
  const merged = { location: item.location ?? google.location, description: item.description ?? google.description, reminder_min: item.reminder_min ?? google.reminder_min, meet_url: item.meet_url ?? google.meet_url, attendees: item.attendees.length ? item.attendees : google.attendees }
  return JSON.stringify(merged) === JSON.stringify(eventDetailsOf(item)) ? item : { ...item, ...merged }
}

/** Estado antigo tinha só início, fim e título. Se eles não mudaram no site, o site conta como inalterado. */
function upgradeState(item: Item, state: string) {
  const [start, end, title] = JSON.parse(state); const site = itemState(item); const [siteStart, siteEnd, siteTitle] = JSON.parse(site)
  return start === siteStart && end === siteEnd && (item.patient_id || title === siteTitle) ? site : state
}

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

/** Envia o item. Nos detalhes, manda só o que difere, para não desfazer a formatação e os lembretes extras criados no Google. */
async function push(token: string, item: Item, event: Event | null): Promise<Item> {
  const current = event && eventDetails(event); const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const differs = (key: Exclude<keyof Details, 'attendees'>) => !current || current[key] !== item[key]
  const guests = invited(item)
  // Trocou o paciente: tira os convidados antes, para o aviso não levar o nome do novo paciente.
  if (event && event.status !== 'cancelled' && event.summary !== eventTitle(item) && current!.attendees.some(email => !guests.includes(email))) {
    const removal = await googleRequest(token, `${EVENTS_URL}/${eventId(item.id)}?sendUpdates=${Date.parse(event.end.dateTime ?? '') > Date.now() ? 'all' : 'none'}`, 'PATCH', { attendees: event.attendees!.filter(g => !isGuest(g) || guests.includes(g.email!.toLowerCase())) })
    if (!removal.ok) throw new Error(`Google respondeu ${removal.status}`)
    return push(token, item, await removal.json())
  }
  const guestsChanged = guests.join() !== (current?.attendees ?? []).join()
  // Mantém a resposta de quem já foi convidado.
  const attendees = [...(event?.attendees ?? []).filter(g => !isGuest(g) || guests.includes(g.email!.toLowerCase())), ...guests.filter(email => !current?.attendees.includes(email)).map(email => ({ email }))]
  const moved = !event || Date.parse(event.start.dateTime ?? '') !== Date.parse(item.start_at) || Date.parse(event.end.dateTime ?? '') !== Date.parse(item.end_at)
  const notify = Date.parse(item.end_at) > Date.now() && (guestsChanged || (guests.length > 0 && (moved || event.status === 'cancelled' || differs('location') || differs('description') || differs('meet_url'))))
  const query = `conferenceDataVersion=1&sendUpdates=${notify ? 'all' : 'none'}`
  const body = { status: 'confirmed', summary: eventTitle(item), start: { dateTime: item.start_at, timeZone, date: null }, end: { dateTime: item.end_at, timeZone, date: null },
    visibility: 'private', colorId: itemColor(item), extendedProperties: { private: { clinica: '1' } },
    ...(guestsChanged && { attendees }), ...(differs('location') && { location: item.location ?? '' }), ...(differs('description') && { description: item.description ?? '' }),
    ...(differs('reminder_min') && { reminders: item.reminder_min === null ? { useDefault: true } : { useDefault: false, overrides: item.reminder_min < 0 ? [] : [{ method: 'popup', minutes: item.reminder_min }] } }),
    ...(item.meet_url?.startsWith('pending-') ? { conferenceData: { createRequest: { requestId: item.meet_url, conferenceSolutionKey: { type: 'hangoutsMeet' } } } } : current?.meet_url && !item.meet_url && { conferenceData: null }) }
  const response = event ? await googleRequest(token, `${EVENTS_URL}/${eventId(item.id)}?${query}`, 'PATCH', body)
    : await googleRequest(token, `${EVENTS_URL}?${query}`, 'POST', { ...body, id: eventId(item.id) })
  if (!event && response.status === 409) return push(token, item, await getEvent(token, item.id))
  if (!response.ok) throw new Error(`Google respondeu ${response.status}`)
  // O link do Meet é criado pelo Google: guarda no site o que ele devolveu.
  const saved: Event = await response.json()
  const waiting = item.meet_url?.startsWith('pending-') && saved.conferenceData?.createRequest?.status?.statusCode !== 'failure'
  const meet_url = saved.hangoutLink ?? (waiting ? item.meet_url : null)
  return meet_url === item.meet_url ? item : saveItem(item, { meet_url })
}

async function getEvent(token: string, id: string): Promise<Event | null> {
  const response = await googleRequest(token, `${EVENTS_URL}/${eventId(id)}`)
  if (response.status === 404 || response.status === 410) return null
  if (!response.ok) throw new Error(`Google respondeu ${response.status}`)
  return response.json()
}

async function saveItem(item: Item, patch: Partial<Item>): Promise<Item> {
  const { error } = await supabase.from('appointments').update(patch).eq('id', item.id); if (error) throw error
  return { ...item, ...patch }
}

/** Leva para o site a mudança feita no Google. Devolve o item como ficou, ou null se saiu do site. */
async function pull(item: Item, event: Event): Promise<Item | null> {
  if (event.status !== 'cancelled') return saveItem(item, { start_at: event.start.dateTime!, end_at: event.end.dateTime!, ...(!item.patient_id && event.summary && { title: event.summary }), ...eventDetails(event), ...(item.status === 'cancelled' && { attendees: item.attendees }) })
  if (item.patient_id) return saveItem(item, { status: 'cancelled' })
  const { error } = await supabase.from('appointments').delete().eq('id', item.id); if (error) throw error
  return null
}

const COLUMNS = 'id, patient_id, title, color, start_at, end_at, status, location, description, reminder_min, meet_url, attendees, patients(full_name)'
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

interface Planned { item: Item; event: Event | null; action: Action }
async function saveStates(states: { appointment_id: string; state: string }[]) {
  if (!states.length) return
  const { error } = await supabase.from('google_sync').upsert(states, { onConflict: 'appointment_id' }); if (error) throw error
}

export async function syncGoogle(token: string, signal?: AbortSignal): Promise<{ changed: boolean; warning: string }> {
  const since = subYears(new Date(), 1).toISOString()
  const [items, states, events] = await Promise.all([
    loadPages<Item>((from, to) => supabase.from('appointments').select(COLUMNS).gte('start_at', since).order('id').range(from, to)),
    loadPages<{ appointment_id: string; state: string }>((from, to) => supabase.from('google_sync').select('appointment_id, state').order('appointment_id').range(from, to)),
    fetchAll<Event>(token, EVENTS_URL, { privateExtendedProperty: 'clinica=1', showDeleted: 'true', timeMin: since, maxResults: '2500', fields: 'nextPageToken,items(id,status,summary,colorId,start,end,location,description,hangoutLink,reminders,attendees)' }),
  ])
  const last = new Map(states.map(s => [s.appointment_id, s.state])); const byId = new Map(events.map(e => [appointmentId(e.id), e]))

  // Evento sem item na lista: confirma no banco, um a um, antes de concluir que o item foi excluído no site.
  const known = new Set(items.map(i => i.id)); const orphans: string[] = []
  const unmatched = [...byId].filter(([id, e]) => !known.has(id) && e.status !== 'cancelled').map(([id]) => id)
  for (let i = 0; i < unmatched.length; i += 100) {
    const ids = unmatched.slice(i, i + 100)
    const { data, error } = await supabase.from('appointments').select(COLUMNS).in('id', ids); if (error) throw error
    items.push(...data as unknown as Item[])
    orphans.push(...ids.filter(id => !data.some(d => d.id === id)))
  }

  const saved: { appointment_id: string; state: string }[] = []; let changed = false; let failures = 0
  const planned: Planned[] = []
  failures += await inBatches(items, 5, async item => {
    const state = last.get(item.id)
    const event = byId.get(item.id) ?? (state && state !== DELETED ? await getEvent(token, item.id) : null)
    // Sincronizado antes de existirem os detalhes: aproveita o que já foi preenchido no Google em vez de apagar.
    const outdated = !!event && !!state && state !== DELETED && JSON.parse(state).length < STATE_FIELDS
    const current = outdated && event.status !== 'cancelled' ? adoptDetails(item, event) : item
    if (current !== item) { await saveItem(item, eventDetailsOf(current)); changed = true }
    const action = decide(current, event, outdated ? upgradeState(current, state) : state)
    if (outdated && ['none', 'record'].includes(action)) planned.push({ item: current, event, action: 'push' })
    else if (action !== 'none') planned.push({ item: current, event, action })
  })
  // Quem espera um link do Meet vai primeiro; depois, as sessões mais próximas de hoje.
  const distance = ({ item }: { item: Item }) => item.meet_url?.startsWith('pending-') ? -1 : Math.abs(Date.parse(item.start_at) - Date.now())
  planned.sort((a, b) => distance(a) - distance(b))
  const removed = planned.filter(p => p.action === 'removed').length
  const tooMany = removed > MAX_DELETIONS

  const apply = async ({ item, event, action }: Planned) => {
    const record = (state: string) => { saved.push({ appointment_id: item.id, state }) }
    if (action === 'removed') { changed = true; if (await pull(item, event!)) record(DELETED); return }
    let current = item
    if (action === 'pull') {
      current = (await pull(item, event!))!
      changed = true
    }
    if (action === 'push' || (action === 'pull' && itemState(current) !== eventState(event!))) {
      const sent = await push(token, current, event)
      changed ||= sent !== current; current = sent
      if (current.meet_url?.startsWith('pending-')) return
    }
    record(itemState(current))
  }
  // Grava aos poucos e para se algo mudou no site: a rodada seguinte continua daqui, já com a mudança.
  const queue = planned.filter(p => !(tooMany && p.action === 'removed'))
  for (let i = 0; i < queue.length; i += SLICE) {
    if (signal?.aborted) return { changed, warning: '' }
    failures += await inBatches(queue.slice(i, i + SLICE), 3, apply)
    await saveStates(saved.splice(0))
  }
  failures += await inBatches(orphans, 5, async id => {
    const response = await googleRequest(token, `${EVENTS_URL}/${eventId(id)}?sendUpdates=${Date.parse(byId.get(id)?.end.dateTime ?? '') > Date.now() ? 'all' : 'none'}`, 'DELETE')
    if (!response.ok && response.status !== 404 && response.status !== 410) throw new Error(`Google respondeu ${response.status}`)
  })

  const warning = tooMany ? `${removed} itens foram apagados no Google de uma vez. Por segurança, o site não mudou. Para enviá-los de novo, desconecte e conecte o Google Agenda.`
    : failures ? `${failures === 1 ? 'Falta 1 item' : `Faltam ${failures} itens`} para sincronizar com o Google. O site continua sozinho em 2 minutos; pode usar normalmente.` : ''
  return { changed, warning }
}

/** Mantém a agenda do site e a do Google iguais enquanto o site estiver aberto. */
export function GoogleSync() {
  const { accessToken } = useGoogleToken(); const qc = useQueryClient()
  // Com dados iniciais, uma mudança no site interrompe até a primeira rodada, que é a mais longa.
  useQuery({ queryKey: SYNC_KEY, initialData: { changed: false, warning: '' }, initialDataUpdatedAt: 0, enabled: !!accessToken, staleTime: 0, gcTime: Infinity, retry: false, refetchInterval: REFRESH_MS, queryFn: async ({ signal }) => {
    const result = await navigator.locks.request('google-sync', () => syncGoogle(accessToken!, signal))
    if (result.changed) qc.invalidateQueries({ queryKey: ['appts'], predicate: q => q.queryKey[1] !== SYNC_KEY[1] })
    return result
  } })
  return null
}

export function useSyncStatus() {
  const qc = useQueryClient()
  const { data, error, isFetching, dataUpdatedAt } = useQuery<{ changed: boolean; warning: string }>({ queryKey: SYNC_KEY, enabled: false })
  const warning = error ? 'Não foi possível sincronizar com o Google Agenda. O site tenta de novo em 2 minutos.' : data?.warning
  const syncNow = () => Promise.all([qc.refetchQueries({ queryKey: SYNC_KEY }), qc.refetchQueries({ queryKey: EVENTS_KEY })])
  return { warning, syncing: isFetching, syncedAt: error ? 0 : dataUpdatedAt, syncNow }
}
