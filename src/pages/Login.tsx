import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import PasswordInput from '../components/PasswordInput'

export default function Login() {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [factorId, setFactorId] = useState<string | null>(null); const [code, setCode] = useState('')
  const [err, setErr] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return setErr(error.status === 400 ? 'E-mail ou senha incorretos.' : `Erro de conexão: ${error.message}`)
    const { data } = await supabase.auth.mfa.listFactors()
    const totp = data?.totp.find(f => f.status === 'verified')
    if (totp) setFactorId(totp.id) // exige 2º fator (app autenticador)
  }
  async function verify(e: FormEvent) {
    e.preventDefault(); setErr('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factorId!, code })
    if (error) setErr('Código inválido.')
    else window.location.reload()
  }
  return (
    <div className="center">
      <form className="card" style={{ width: 340 }} onSubmit={factorId ? verify : submit}>
        <h1>Clínica</h1>
        {factorId ? (
          <><label>Código do autenticador</label><input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)} /></>
        ) : (<>
          <label>E-mail</label><input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required />
          <label>Senha</label><PasswordInput autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
        </>)}
        {err && <p className="err">{err}</p>}
        <p><button style={{ width: '100%' }}>Entrar</button></p>
      </form>
    </div>
  )
}
