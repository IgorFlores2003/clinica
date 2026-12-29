import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import Logo from '../components/Logo'
import PasswordInput from '../components/PasswordInput'

export default function Login() {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setErr(error.status === 400 ? 'E-mail ou senha incorretos.' : `Erro de conexão: ${error.message}`)
  }
  return (
    <div className="center"><form className="card" style={{ width: 360, maxWidth: '100%' }} onSubmit={submit}>
      <h1 className="login-logo"><Logo variant="primary" width={250} /></h1>
      <label>E-mail</label><input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required />
      <label>Senha</label><PasswordInput autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
      {err && <p className="err">{err}</p>}
      <p><button style={{ width: '100%' }} disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button></p>
    </form></div>
  )
}
