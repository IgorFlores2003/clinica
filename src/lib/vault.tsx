import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { supabase } from './supabase'
import Logo from '../components/Logo'
import PasswordInput from '../components/PasswordInput'
import { useAuth } from './useAuth'
import { b64, decryptBytes, decryptText, deriveKey, encryptBytes, encryptText, unb64 } from './crypto'

interface Vault {
  encText: (t: string) => Promise<string>; decText: (s: string) => Promise<string>
  encFile: (d: Uint8Array) => Promise<Uint8Array>; decFile: (d: Uint8Array) => Promise<Uint8Array>
}
const Ctx = createContext<Vault | null>(null)
export const useVault = () => useContext(Ctx)!

/** Pede a senha do cofre. A chave fica só na memória e some ao sair/recarregar. */
export function VaultGate({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const [key, setKey] = useState<CryptoKey | null>(null)
  const [row, setRow] = useState<{ salt: string; check_enc: string } | null | undefined>(undefined)
  const [pass, setPass] = useState(''); const [pass2, setPass2] = useState(''); const [err, setErr] = useState('')

  useEffect(() => { if (!session) setKey(null) }, [session])
  useEffect(() => {
    supabase.from('vault').select('salt, check_enc').maybeSingle().then(({ data }) => setRow(data))
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('')
    try {
      if (!row) {
        if (pass.length < 12) return setErr('Use ao menos 12 caracteres.')
        if (pass !== pass2) return setErr('As senhas não conferem.')
        const salt = crypto.getRandomValues(new Uint8Array(16)); const k = await deriveKey(pass, salt)
        const check_enc = await encryptText(k, 'ok')
        const { error } = await supabase.from('vault').insert({ salt: b64(salt), check_enc }); if (error) throw error
        setKey(k)
      } else {
        const k = await deriveKey(pass, unb64(row.salt))
        if ((await decryptText(k, row.check_enc)) !== 'ok') throw new Error()
        setKey(k)
      }
    } catch { setErr('Senha do cofre incorreta.') }
  }

  if (row === undefined) return <div className="center">Carregando…</div>
  if (!key) return (
    <div className="center"><form className="card" style={{ width: 380 }} onSubmit={submit}>
      <div className="login-logo"><Logo variant="symbol" width={44} /></div>
      <h1>{row ? 'Desbloquear cofre' : 'Criar senha do cofre'}</h1>
      <p className="mut">{row ? 'Prontuários, notas e documentos são criptografados com esta senha.'
        : 'Esta senha criptografa prontuários, notas e documentos. Ela NÃO pode ser recuperada: se perder, os dados ficam ilegíveis. Guarde em um gerenciador de senhas.'}</p>
      <label>Senha do cofre</label><PasswordInput autoComplete="off" value={pass} onChange={e => setPass(e.target.value)} required />
      {!row && <><label>Repita a senha</label><PasswordInput autoComplete="off" value={pass2} onChange={e => setPass2(e.target.value)} required /></>}
      {err && <p className="err">{err}</p>}<p><button style={{ width: '100%' }}>{row ? 'Desbloquear' : 'Criar cofre'}</button></p>
    </form></div>)
  return <Ctx.Provider value={{
    encText: t => encryptText(key, t), decText: s => decryptText(key, s),
    encFile: d => encryptBytes(key, d), decFile: d => decryptBytes(key, d),
  }}>{children}</Ctx.Provider>
}
