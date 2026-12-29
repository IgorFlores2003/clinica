import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { supabase } from './supabase'
import Logo from '../components/Logo'
import { audit } from './audit'

/** Se a conta tem autenticador, exige o código (sessão aal2) antes de mostrar qualquer dado. */
export default function MfaGate({ children }: { children: ReactNode }) {
  const [need, setNeed] = useState<string | null | undefined>(undefined) // factorId pendente
  const [code, setCode] = useState(''); const [err, setErr] = useState('')

  async function check() {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (data?.currentLevel === 'aal1' && data.nextLevel === 'aal2') {
      const f = await supabase.auth.mfa.listFactors()
      setNeed(f.data?.totp.find(x => x.status === 'verified')?.id ?? null)
    } else {
      setNeed(null)
      if (!sessionStorage.getItem('audited')) { sessionStorage.setItem('audited', '1'); audit('LOGIN') }
    }
  }
  useEffect(() => { check() }, [])

  async function verify(e: FormEvent) {
    e.preventDefault(); setErr('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: need!, code: code.trim() })
    if (error) setErr('Código inválido. Confira o horário do celular.'); else { setCode(''); check() }
  }
  if (need === undefined) return <div className="center">Carregando…</div>
  if (need) return <div className="center"><form className="card" style={{ width: 340 }} onSubmit={verify}>
    <div className="login-logo"><Logo variant="symbol" width={44} /></div>
    <h1>Verificação em 2 etapas</h1><p className="mut">Digite o código de 6 dígitos do seu app autenticador.</p>
    <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
    {err && <p className="err">{err}</p>}
    <p className="row"><button style={{ flex: 1 }}>Verificar</button><button type="button" className="link" onClick={() => supabase.auth.signOut({ scope: 'local' })}>sair</button></p>
  </form></div>
  return <>{children}</>
}
