import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { useVault } from './vault'

// Público por natureza: o Google só aceita este ID nos endereços cadastrados no projeto.
const CLIENT_ID = '651516486769-t5397q2mcgftteb5q2mnirf0bavjahog.apps.googleusercontent.com'
const SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly'
const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const TOKEN_KEY = ['google-token']
const RENEW_MS = 50 * 60 * 1000 // o Google expira o acesso em 1 hora

interface CallbackMessage { state: string | null; code: string | null; error: string | null }
interface Tokens { accessToken: string; refreshToken?: string }
interface GoogleDate { date?: string; dateTime?: string }
interface GoogleItem { id: string; summary?: string; htmlLink: string; start: GoogleDate; end: GoogleDate }
export interface GoogleEvent { id: string; title: string; url: string; start: string; end: string; allDay: boolean }

class GoogleError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

async function callServer(body: object): Promise<Tokens> {
  const { data: { session } } = await supabase.auth.getSession()
  const response = await fetch('/api/google-token', { method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` } })
  if (!response.ok) throw new GoogleError(response.status, 'Não foi possível conectar ao Google Agenda.')
  return response.json()
}

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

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
    scope: SCOPE, state, access_type: 'offline', prompt: 'consent', code_challenge: challenge, code_challenge_method: 'S256' })}`
  const { code } = await answer
  channel.close()
  if (!code) throw new Error('O Google Agenda não foi conectado. Tente de novo e aceite a permissão.')
  return { code, codeVerifier }
}

async function fetchEvents(accessToken: string, range: { from: string; to: string }): Promise<GoogleEvent[]> {
  const items: GoogleItem[] = []
  let pageToken: string | undefined
  do {
    const params = new URLSearchParams({ timeMin: range.from, timeMax: range.to, singleEvents: 'true', orderBy: 'startTime', maxResults: '250',
      fields: 'nextPageToken,items(id,summary,htmlLink,start,end)', ...(pageToken && { pageToken }) })
    const response = await fetch(`${EVENTS_URL}?${params}`, { headers: { Authorization: `Bearer ${accessToken}` } })
    if (!response.ok) throw new Error('Não foi possível carregar o Google Agenda.')
    const page = await response.json() as { items?: GoogleItem[]; nextPageToken?: string }
    items.push(...page.items ?? [])
    pageToken = page.nextPageToken
  } while (pageToken)
  return items.map(i => ({ id: `google:${i.id}`, title: i.summary ?? 'Ocupado', url: i.htmlLink, allDay: !!i.start.date,
    start: (i.start.dateTime ?? i.start.date)!, end: (i.end.dateTime ?? i.end.date)! }))
}

/** Conecta uma vez e reconecta sozinho: a autorização fica criptografada com a senha do cofre. */
export function useGoogleCalendar(range: { from: string; to: string } | null) {
  const v = useVault(); const qc = useQueryClient()
  const readRefreshToken = async () => {
    const { data, error } = await supabase.from('google_connections').select('token_enc').maybeSingle(); if (error) throw error
    return data ? v.decText(data.token_enc) : null
  }
  const forget = async () => { const { data } = await supabase.auth.getUser()
    const { error } = await supabase.from('google_connections').delete().eq('owner_id', data.user!.id); if (error) throw error }

  const token = useQuery({ queryKey: TOKEN_KEY, staleTime: RENEW_MS, refetchInterval: RENEW_MS, retry: 1, queryFn: async () => {
    const refreshToken = await readRefreshToken()
    if (!refreshToken) return null
    try { return (await callServer({ refreshToken })).accessToken } catch (e) {
      if (e instanceof GoogleError && e.status === 409) { await forget(); return null }
      throw e
    } } })
  const accessToken = token.data ?? null
  const events = useQuery({ enabled: !!accessToken && !!range, queryKey: ['google-events', range, accessToken], gcTime: 0, retry: 1,
    queryFn: () => fetchEvents(accessToken!, range!) })

  async function connect() {
    const redirectUri = `${location.origin}/google-callback.html`
    const { accessToken, refreshToken } = await callServer({ ...await requestCode(redirectUri), redirectUri })
    if (!refreshToken) throw new Error('O Google não liberou a conexão automática. Tente de novo.')
    const { error } = await supabase.from('google_connections').upsert({ token_enc: await v.encText(refreshToken), updated_at: new Date().toISOString() }, { onConflict: 'owner_id' })
    if (error) throw error
    await qc.cancelQueries({ queryKey: TOKEN_KEY }); qc.setQueryData(TOKEN_KEY, accessToken)
  }
  async function disconnect() {
    const refreshToken = await readRefreshToken()
    await forget()
    await qc.cancelQueries({ queryKey: TOKEN_KEY }); qc.setQueryData(TOKEN_KEY, null)
    if (refreshToken) await callServer({ refreshToken, revoke: true }).catch(() => {
      throw new Error('O app foi desconectado, mas o Google não confirmou. Remova o acesso também em myaccount.google.com/permissions.') })
  }
  return { connected: !!accessToken, loading: token.isLoading, events: accessToken ? events.data ?? [] : [], error: (token.error ?? events.error) as Error | null, connect, disconnect }
}
