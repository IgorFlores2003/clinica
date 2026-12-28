import { useState, type FormEvent } from 'react'
import type { Patient } from '../lib/types'
import { maskCPF, maskPhone, validCPF } from '../lib/br'

export const emptyPatient = { full_name: '', birth_date: '', cpf: '', rg: '', address: '', email: '', phone: '',
  emergency_name: '', emergency_relation: '', emergency_phone: '', session_price: '', cancel_price: '' }
type F = typeof emptyPatient
const fields: [keyof F, string, boolean, string?][] = [
  ['full_name', 'Nome completo', true], ['birth_date', 'Data de nascimento', true, 'date'], ['cpf', 'CPF', true], ['rg', 'RG', false],
  ['address', 'Endereço completo', true], ['email', 'E-mail', true, 'email'], ['phone', 'Telefone', true, 'tel'],
  ['emergency_name', 'Contato de emergência — nome', true], ['emergency_relation', 'Parentesco', true],
  ['emergency_phone', 'Telefone de emergência', true, 'tel'],
  ['session_price', 'Valor da sessão (R$)', true, 'number'], ['cancel_price', 'Valor do cancelamento (R$)', true, 'number'],
]
export const toForm = (p: Patient): F => ({ ...p, rg: p.rg ?? '', session_price: String(p.session_price), cancel_price: String(p.cancel_price) }) as F
export const toRow = (f: F) => ({ ...f, rg: f.rg || null, session_price: Number(f.session_price), cancel_price: Number(f.cancel_price) })

export default function PatientForm({ initial = emptyPatient, onSubmit, error }: { initial?: F; onSubmit: (f: F) => void; error?: string }) {
  const [form, setForm] = useState(initial); const [local, setLocal] = useState('')
  const mask = (k: keyof F, v: string) => k === 'cpf' ? maskCPF(v) : k === 'phone' || k === 'emergency_phone' ? maskPhone(v) : v
  const submit = (e: FormEvent) => {
    e.preventDefault(); setLocal('')
    if (!validCPF(form.cpf) && !form.full_name.startsWith('[DEMO]')) return setLocal('CPF inválido.')
    onSubmit(form)
  }
  return <form className="card grid" onSubmit={submit}>
    {fields.map(([k, label, req, type]) => <div key={k}><label>{label}{req && ' *'}</label>
      <input type={type ?? 'text'} step={type === 'number' ? '0.01' : undefined} required={req} value={form[k]} inputMode={k === 'cpf' || type === 'tel' ? 'numeric' : undefined} onChange={e => setForm({ ...form, [k]: mask(k, e.target.value) })} /></div>)}
    <div style={{ alignSelf: 'end' }}><button>Salvar</button>{(local || error) && <span className="err"> {local || error}</span>}</div>
  </form>
}
