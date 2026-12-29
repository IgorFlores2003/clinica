const { VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY } = process.env

export const reply = (status: number, body: object) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
export const authConfigured = Boolean(VITE_SUPABASE_URL && VITE_SUPABASE_ANON_KEY)

export async function isSignedIn(request: Request) {
  const authorization = request.headers.get('authorization')
  if (!authorization) return false
  const user = await fetch(new URL('/auth/v1/user', VITE_SUPABASE_URL!.trim()), { headers: { authorization, apikey: VITE_SUPABASE_ANON_KEY!.trim() } })
  return user.ok
}

/** Só depois de isSignedIn, que é quem confirma que o token é verdadeiro. */
export function passedMfa(request: Request) {
  try {
    const payload = request.headers.get('authorization')!.split('.')[1]
    return JSON.parse(Buffer.from(payload, 'base64url').toString()).aal === 'aal2'
  } catch { return false }
}
