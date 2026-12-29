import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { audit } from '../lib/audit'

const TABLES = ['patients', 'appointment_series', 'appointments', 'expenses', 'patient_records', 'session_docs', 'patient_documents', 'test_definitions', 'test_assignments', 'vault', 'psychologist_profile']
const LABEL: Record<string, string> = { INSERT: 'Criou', UPDATE: 'Alterou', DELETE: 'Excluiu', LOGIN: 'Entrou no sistema', EXPORT: 'Exportou backup' }
const TBL: Record<string, string> = { patients: 'paciente', appointments: 'item da agenda', psychologist_profile: 'perfil', google_connections: 'conexão com o Google Agenda', expenses: 'despesa', patient_records: 'documento do paciente', session_docs: 'nota/prontuário', patient_documents: 'arquivo', test_definitions: 'teste', test_assignments: 'aplicação de teste' }

export default function Security() {
  const qc = useQueryClient()
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState(''); const [msg, setMsg] = useState('')

  const factors = useQuery({ queryKey: ['factors'], queryFn: async () => (await supabase.auth.mfa.listFactors()).data?.totp ?? [] })
  const log = useQuery({ queryKey: ['audit'], queryFn: async () =>
    (await supabase.from('audit_log').select('*').order('at', { ascending: false }).limit(100)).data ?? [] })
  const verified = factors.data?.filter(f => f.status === 'verified') ?? []

  async function start() {
    setMsg('')
    const all = await supabase.auth.mfa.listFactors()
    for (const f of all.data?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Autenticador ${new Date().toLocaleDateString('pt-BR')}` })
    if (error) return setMsg(error.message)
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
  }
  async function confirm() {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enroll!.id, code: code.trim() })
    if (error) return setMsg('Código inválido, tente o próximo.')
    setEnroll(null); setCode(''); setMsg('Verificação em 2 etapas ativada ✓'); qc.invalidateQueries({ queryKey: ['factors'] })
  }
  async function remove(id: string) {
    if (!window.confirm('Desativar a verificação em 2 etapas? Sua conta ficará menos protegida.')) return
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id })
    setMsg(error ? error.message : 'Autenticador removido.'); qc.invalidateQueries({ queryKey: ['factors'] })
  }
  async function backup() {
    const out: Record<string, unknown> = { exported_at: new Date().toISOString(), note: 'Campos *_enc estão criptografados com a senha do cofre.' }
    for (const t of TABLES) { const { data, error } = await supabase.from(t).select('*'); if (error) return setMsg(`${t}: ${error.message}`); out[t] = data }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }))
    a.download = `backup-clinica-${new Date().toISOString().slice(0, 10)}.json`; a.click()
    await audit('EXPORT', 'backup JSON'); qc.invalidateQueries({ queryKey: ['audit'] })
  }

  return (<>
    <h1>Segurança</h1>
    {msg && <p className="card">{msg}</p>}
    <div className="card"><h3>Verificação em 2 etapas</h3>
      {verified.length ? <><p>✅ Ativa. Ao entrar, o sistema pede o código do app autenticador — e o banco recusa qualquer acesso sem ele.</p>
        {verified.map(f => <p key={f.id} className="row">{f.friendly_name}<button className="link" onClick={() => remove(f.id)}>remover</button></p>)}</>
        : !enroll && <><p className="mut">Recomendado. Use Google Authenticator, Microsoft Authenticator, 1Password ou Authy.</p><button onClick={start}>Ativar</button></>}
      {enroll && <div><p>1. Escaneie o QR code no app autenticador:</p>
        <img src={enroll.qr} alt="QR code" width={200} height={200} style={{ background: '#fff', padding: 8, borderRadius: 8 }} />
        <p className="mut">Ou digite a chave: <code>{enroll.secret}</code></p>
        <p>2. Digite o código de 6 dígitos:</p>
        <div className="row"><input style={{ width: 160 }} inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
          <button onClick={confirm} disabled={code.length !== 6}>Confirmar</button><button className="link" onClick={() => setEnroll(null)}>cancelar</button></div></div>}
    </div>
    <div className="card"><h3>Backup</h3>
      <p className="mut">Baixa todos os seus dados em um arquivo. Prontuários, notas e documentos continuam criptografados (só abrem com a senha do cofre). Os arquivos enviados não entram — baixe-os pela ficha do paciente.</p>
      <button className="ghost" onClick={backup}>Baixar backup</button></div>
    <div className="card"><h3>Registro de atividades</h3>
      <table><tbody>{log.data?.map(l => <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{new Date(l.at).toLocaleString('pt-BR')}</td>
        <td>{LABEL[l.action] ?? l.action} {l.table_name ? TBL[l.table_name] ?? l.table_name : ''}</td><td className="mut">{l.detail}</td></tr>)}</tbody></table>
      {!log.data?.length && <p className="mut">Nenhuma atividade ainda.</p>}</div>
  </>)
}
