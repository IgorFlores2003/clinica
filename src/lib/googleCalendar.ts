import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { isAuthSessionMissingError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { useVault } from './vault'

// Público por natureza: o Google só aceita este ID nos endereços cadastrados no projeto.
const CLIENT_ID = '651516486769-t5397q2mcgftteb5q2mnirf0bavjahog.apps.googleusercontent.com'
const SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly', 'https://www.googleapis.com/auth/tasks.readonly']
export const CALENDAR_API = 'https://www.googleapis.com/calendar/v3'
const TASKS_API = 'https://tasks.googleapis.com/tasks/v1'
const NO_EVENTS: GoogleEvent[] = []
export const EVENTS_KEY = ['google-events']
const TOKEN_KEY = ['google-token']
/** Itens enviados pelo site; o resto do id é o id do item na agenda. */
export const EVENT_PREFIX = 'clinica'
export const REFRESH_MS = 2 * 60 * 1000
const RENEW_MS = 50 * 60 * 1000 // o Google expira o acesso em 1 hora

interface CallbackMessage { state: string | null; code: string | null; error: string | null }
interface Tokens { accessToken: string; refreshToken?: string; scope?: string }
interface Range { from: string; to: string }
interface Loaded { events: GoogleEvent[]; incomplete: boolean }
interface GoogleTask { id: string; title?: string; due?: string; status: string; webViewLink?: string }
interface GoogleDate { date?: string; dateTime?: string }
export interface GoogleItem { id: string; summary?: string; htmlLink: string; start: GoogleDate; end: GoogleDate }
export interface GoogleEvent { id: string; title: string; url: string; start: string; end?: string; allDay: boolean }

class GoogleError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

/** O login pode ter sido encerrado no servidor enquanto a tela segue aberta: volta para a entrada em vez de falhar sem explicar. */
async function leaveIfSessionEnded() {
  const { error } = await supabase.auth.getUser()
  if (isAuthSessionMissingError(error)) await supabase.auth.signOut({ scope: 'local' })
}

async function callServer(body: object): Promise<Tokens> {
  const { data: { session } } = await supabase.auth.getSession()
  const response = await fetch('/api/google-token', { method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` } })
  if (response.status === 401) await leaveIfSessionEnded()
  if (!response.ok) throw new GoogleError(response.status, 'Não foi possível conectar ao Google Agenda.')
  return response.json()
}

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const hasAllScopes = (scope = '') => SCOPES.every(s => scope.split(' ').includes(s))

let pending: BroadcastChannel | undefined
/** Abre a permissão do Google numa janela e devolve o código de autorização. */
async function requestCode(redirectUri: string) {
  const popup = window.open('', 'google-calendar', 'width=520,height=680')
  if (!popup) throw new Error('Permita pop-ups para conectar o Google Agenda.')
  const state = crypto.randomUUID(); const codeVerifier = base64Url(crypto.getRandomValues(new Uint8Array(32)))
  const challenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier))))
  pending?.close()
  const channel = pending = new BroadcastChannel('google-calendar')
  const answer = new Promise<CallbackMessage>(resolve => { channel.onmessage = ({ data }: MessageEvent<CallbackMessage>) => { if (data.state === state) resolve(data) } })
  popup.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: redirectUri, response_type: 'code',
    scope: SCOPES.join(' '), state, access_type: 'offline', prompt: 'consent', code_challenge: challenge, code_challenge_method: 'S256' })}`
  const { code } = await answer
  channel.close()
  if (!code) throw new Error('O Google Agenda não foi conectado. Tente de novo e aceite a permissão.')
  return { code, codeVerifier }
}

const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000]
const isRateLimit = async (response: Response) => response.status === 429 || (response.status === 403 && /rateLimitExceeded/i.test(await response.clone().text()))

/** O Google limita pedidos em sequência: quando ele recusa por isso, espera e tenta de novo. */
export async function googleRequest(accessToken: string, url: string, method = 'GET', body?: object) {
  const send = () => fetch(url, { method, body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${accessToken}`, ...(body && { 'Content-Type': 'application/json' }) } })
  let response = await send()
  for (const delay of RETRY_DELAYS_MS) {
    if (!await isRateLimit(response)) break
    await new Promise(resolve => setTimeout(resolve, delay * (1 + Math.random() / 2)))
    response = await send()
  }
  return response
}

export async function fetchAll<T>(accessToken: string, url: string, query: Record<string, string>): Promise<T[]> {
  const items: T[] = []
  let pageToken: string | undefined
  do {
    const response = await googleRequest(accessToken, `${url}?${new URLSearchParams({ ...query, ...(pageToken && { pageToken }) })}`)
    if (!response.ok) throw new Error(`Google respondeu ${response.status}`)
    const page = await response.json() as { items?: T[]; nextPageToken?: string }
    items.push(...page.items ?? [])
    pageToken = page.nextPageToken
  } while (pageToken)
  return items
}

async function fetchCalendars(accessToken: string, range: Range): Promise<Loaded> {
  const calendars = await fetchAll<{ id: string }>(accessToken, `${CALENDAR_API}/users/me/calendarList`, { fields: 'nextPageToken,items(id)' })
  return settle(calendars.map(async ({ id: calendarId }) => {
    const items = await fetchAll<GoogleItem>(accessToken, `${CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events`, {
      timeMin: range.from, timeMax: range.to, singleEvents: 'true', orderBy: 'startTime', maxResults: '250', fields: 'nextPageToken,items(id,summary,htmlLink,start,end)' })
    return items.filter(i => !i.id.startsWith(EVENT_PREFIX)).map(i => ({ id: `google:${calendarId}:${i.id}`, title: i.summary ?? 'Ocupado', url: i.htmlLink, allDay: !!i.start.date,
      start: (i.start.dateTime ?? i.start.date)!, end: (i.end.dateTime ?? i.end.date)! }))
  }))
}

// A API de tarefas informa só o dia do prazo, nunca o horário.
async function fetchTasks(accessToken: string, range: Range): Promise<Loaded> {
  const day = (iso: string) => `${format(new Date(iso), 'yyyy-MM-dd')}T00:00:00Z`
  const lists = await fetchAll<{ id: string }>(accessToken, `${TASKS_API}/users/@me/lists`, { fields: 'nextPageToken,items(id)' })
  return settle(lists.map(async ({ id: listId }) => {
    const items = await fetchAll<GoogleTask>(accessToken, `${TASKS_API}/lists/${encodeURIComponent(listId)}/tasks`, {
      dueMin: day(range.from), dueMax: day(range.to), showCompleted: 'true', showHidden: 'true', maxResults: '100', fields: 'nextPageToken,items(id,title,due,status,webViewLink)' })
    return items.filter(i => i.due).map(i => ({ id: `task:${i.id}`, title: `${i.status === 'completed' ? 'Tarefa concluída' : 'Tarefa'}: ${i.title || 'sem título'}`,
      url: i.webViewLink ?? 'https://tasks.google.com', allDay: true, start: i.due!.slice(0, 10) }))
  }))
}

/** Uma agenda com falha não esconde as outras: junta o que carregou e avisa que faltou algo. */
async function settle(requests: Promise<GoogleEvent[]>[]): Promise<Loaded> {
  const results = await Promise.allSettled(requests)
  return { events: results.flatMap(r => r.status === 'fulfilled' ? r.value : []), incomplete: results.some(r => r.status === 'rejected') }
}

async function fetchEverything(accessToken: string, range: Range) {
  const [calendars, tasks] = await Promise.allSettled([fetchCalendars(accessToken, range), fetchTasks(accessToken, range)])
  const loaded = [calendars, tasks].flatMap(r => r.status === 'fulfilled' ? [r.value] : [])
  const failed = (r: PromiseSettledResult<Loaded>) => r.status === 'rejected' || r.value.incomplete
  const missing = [failed(calendars) && 'agendas', failed(tasks) && 'tarefas'].filter(Boolean).join(' e ')
  return { events: loaded.flatMap(l => l.events), warning: missing && `Não foi possível carregar todas as ${missing} do Google.` }
}

/** Renova o acesso sozinho: a autorização fica criptografada com a senha do cofre. */
export function useGoogleToken() {
  const v = useVault()
  const readRefreshToken = async () => {
    const { data, error } = await supabase.from('google_connections').select('token_enc').maybeSingle(); if (error) throw error
    return data ? v.decText(data.token_enc) : null
  }
  const forget = async () => { const { data } = await supabase.auth.getUser()
    const { error } = await supabase.from('google_connections').delete().eq('owner_id', data.user!.id); if (error) throw error }

  const token = useQuery({ queryKey: TOKEN_KEY, staleTime: RENEW_MS, refetchInterval: RENEW_MS, retry: 1, queryFn: async (): Promise<{ accessToken?: string; outdated?: boolean } | null> => {
    const refreshToken = await readRefreshToken()
    if (!refreshToken) return null
    try { const { accessToken, scope } = await callServer({ refreshToken }); return hasAllScopes(scope) ? { accessToken } : { outdated: true } } catch (e) {
      if (e instanceof GoogleError && e.status === 409) { await forget(); return null }
      throw e
    } } })
  return { token, accessToken: token.data?.accessToken ?? null, readRefreshToken, forget }
}

export function useGoogleCalendar(range: Range | null) {
  const v = useVault(); const qc = useQueryClient(); const { token, accessToken, readRefreshToken, forget } = useGoogleToken()
  const events = useQuery({ enabled: !!accessToken && !!range, queryKey: [...EVENTS_KEY, range, accessToken], gcTime: 0, retry: 1, refetchInterval: REFRESH_MS,
    queryFn: () => fetchEverything(accessToken!, range!) })

  async function connect() {
    const redirectUri = `${location.origin}/google-callback.html`
    const { accessToken, refreshToken, scope } = await callServer({ ...await requestCode(redirectUri), redirectUri })
    if (!hasAllScopes(scope)) throw new Error('Faltou uma permissão. Conecte de novo e marque todas as caixinhas na tela do Google.')
    if (!refreshToken) throw new Error('O Google não liberou a conexão automática. Tente de novo.')
    // Pode ser outra conta: esquece o que foi sincronizado antes, para enviar tudo de novo.
    const { data } = await supabase.auth.getUser()
    const { error: resetError } = await supabase.from('google_sync').delete().eq('owner_id', data.user!.id); if (resetError) throw resetError
    const { error } = await supabase.from('google_connections').upsert({ token_enc: await v.encText(refreshToken), updated_at: new Date().toISOString() }, { onConflict: 'owner_id' })
    if (error) throw error
    await qc.cancelQueries({ queryKey: TOKEN_KEY }); qc.setQueryData(TOKEN_KEY, { accessToken })
  }
  async function disconnect() {
    const refreshToken = await readRefreshToken()
    await forget()
    await qc.cancelQueries({ queryKey: TOKEN_KEY }); qc.setQueryData(TOKEN_KEY, null)
    if (refreshToken) await callServer({ refreshToken, revoke: true }).catch(() => {
      throw new Error('O app foi desconectado, mas o Google não confirmou. Remova o acesso também em myaccount.google.com/permissions.') })
  }
  const warning = token.error ? 'Não foi possível conectar ao Google Agenda.' : token.data?.outdated ? 'Conecte o Google Agenda de novo para deixar tudo igual nos dois lados.' : events.data?.warning
  return { connected: !!accessToken, loading: token.isLoading, events: accessToken ? events.data?.events ?? NO_EVENTS : NO_EVENTS, warning, connect, disconnect }
}
