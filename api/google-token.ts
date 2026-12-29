// Troca e renova o acesso ao Google Agenda. A chave secreta fica só aqui e nada é guardado:
// quem guarda a autorização é o app, criptografada com a senha do cofre.
const CLIENT_ID = '651516486769-t5397q2mcgftteb5q2mnirf0bavjahog.apps.googleusercontent.com'
const { GOOGLE_CLIENT_SECRET, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY } = process.env

interface Body { code?: string; codeVerifier?: string; redirectUri?: string; refreshToken?: string; revoke?: boolean }
const reply = (status: number, body: object) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const post = (url: string, form: Record<string, string>) => fetch(url, { method: 'POST', body: new URLSearchParams(form) })

async function isSignedIn(request: Request) {
  const authorization = request.headers.get('authorization')
  if (!authorization) return false
  const user = await fetch(new URL('/auth/v1/user', VITE_SUPABASE_URL!.trim()), { headers: { authorization, apikey: VITE_SUPABASE_ANON_KEY!.trim() } })
  return user.ok
}

export async function POST(request: Request) {
  if (!GOOGLE_CLIENT_SECRET || !VITE_SUPABASE_URL || !VITE_SUPABASE_ANON_KEY) return reply(503, { error: 'not_configured' })
  if (!await isSignedIn(request)) return reply(401, { error: 'unauthorized' })
  const body = await request.json().catch(() => ({})) as Body
  const fields = [body.code, body.codeVerifier, body.redirectUri, body.refreshToken]
  if (fields.some(f => f !== undefined && typeof f !== 'string')) return reply(400, { error: 'invalid_request' })

  if (body.revoke && body.refreshToken) {
    const revoked = await post('https://oauth2.googleapis.com/revoke', { token: body.refreshToken })
    return reply(revoked.ok ? 200 : 502, {})
  }
  const grant: Record<string, string> | null = body.refreshToken ? { grant_type: 'refresh_token', refresh_token: body.refreshToken }
    : body.code && body.codeVerifier && body.redirectUri
      ? { grant_type: 'authorization_code', code: body.code, code_verifier: body.codeVerifier, redirect_uri: body.redirectUri } : null
  if (!grant) return reply(400, { error: 'invalid_request' })

  const google = await post('https://oauth2.googleapis.com/token', { client_id: CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET.trim(), ...grant })
  const token = await google.json().catch(() => ({})) as { access_token?: string; refresh_token?: string; scope?: string; error?: string }
  if (!google.ok || !token.access_token) return reply(token.error === 'invalid_grant' ? 409 : 502, { error: token.error ?? 'google_error' })
  return reply(200, { accessToken: token.access_token, refreshToken: token.refresh_token, scope: token.scope })
}
