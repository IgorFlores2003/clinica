import { useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'

// Público por natureza: o Google só aceita este ID nos endereços cadastrados no projeto.
const CLIENT_ID = '651516486769-t5397q2mcgftteb5q2mnirf0bavjahog.apps.googleusercontent.com'
const SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly'
const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'

interface CallbackMessage { state: string | null; token: string | null; expiresIn: number; error: string | null }
interface GoogleDate { date?: string; dateTime?: string }
interface GoogleItem { id: string; summary?: string; htmlLink: string; start: GoogleDate; end: GoogleDate }
export interface GoogleEvent { id: string; title: string; url: string; start: string; end: string; allDay: boolean }

// O acesso fica só na memória: some ao recarregar, ao sair ou quando o Google o expira (cerca de 1 hora).
let token: string | null = null
let expiry: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

function setToken(next: string | null, expiresIn = 0) {
  clearTimeout(expiry)
  token = next
  if (next) expiry = setTimeout(() => setToken(null), expiresIn * 1000)
  listeners.forEach(listener => listener())
}
supabase.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') setToken(null) })

export const disconnectGoogle = () => setToken(null)

let pending: BroadcastChannel | undefined
export function connectGoogle(onError: (message: string) => void) {
  const state = crypto.randomUUID()
  const params = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: `${location.origin}/google-callback.html`, response_type: 'token', scope: SCOPE, state })
  const popup = window.open(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, 'google-calendar', 'width=520,height=680')
  if (!popup) return onError('Permita pop-ups para conectar o Google Agenda.')
  pending?.close()
  const channel = pending = new BroadcastChannel('google-calendar')
  channel.onmessage = ({ data }: MessageEvent<CallbackMessage>) => {
    if (data.state !== state) return
    channel.close()
    if (data.token) setToken(data.token, data.expiresIn)
    else onError('O Google Agenda não foi conectado. Tente de novo e aceite a permissão.')
  }
}

async function fetchEvents(accessToken: string, range: { from: string; to: string }): Promise<GoogleEvent[]> {
  const items: GoogleItem[] = []
  let pageToken: string | undefined
  do {
    const params = new URLSearchParams({ timeMin: range.from, timeMax: range.to, singleEvents: 'true', orderBy: 'startTime', maxResults: '250',
      fields: 'nextPageToken,items(id,summary,htmlLink,start,end)', ...(pageToken && { pageToken }) })
    const response = await fetch(`${EVENTS_URL}?${params}`, { headers: { Authorization: `Bearer ${accessToken}` } })
    if (response.status === 401) { if (token === accessToken) setToken(null); return [] }
    if (!response.ok) throw new Error('Não foi possível carregar o Google Agenda.')
    const page = await response.json() as { items?: GoogleItem[]; nextPageToken?: string }
    items.push(...page.items ?? [])
    pageToken = page.nextPageToken
  } while (pageToken)
  return items.map(i => ({ id: `google:${i.id}`, title: i.summary ?? 'Ocupado', url: i.htmlLink, allDay: !!i.start.date,
    start: (i.start.dateTime ?? i.start.date)!, end: (i.end.dateTime ?? i.end.date)! }))
}

export function useGoogleEvents(range: { from: string; to: string } | null) {
  const accessToken = useSyncExternalStore(subscribe, () => token)
  const query = useQuery({ enabled: !!accessToken && !!range, queryKey: ['google-events', range, accessToken], gcTime: 0, retry: 1,
    queryFn: () => fetchEvents(accessToken!, range!) })
  return { connected: !!accessToken, events: accessToken ? query.data ?? [] : [], error: query.error as Error | null }
}
