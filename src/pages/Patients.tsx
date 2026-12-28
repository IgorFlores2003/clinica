import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { brl, type Patient } from '../lib/types'
import PatientForm, { toRow } from '../components/PatientForm'

export default function Patients() {
  const qc = useQueryClient(); const [open, setOpen] = useState(false); const [all, setAll] = useState(false)
  const { data = [] } = useQuery({ queryKey: ['patients'], queryFn: async () => {
    const { data, error } = await supabase.from('patients').select('*').order('full_name'); if (error) throw error
    return data as Patient[] } })
  const add = useMutation({
    mutationFn: async (f: Parameters<typeof toRow>[0]) => { const { error } = await supabase.from('patients').insert(toRow(f)); if (error) throw error },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['patients'] }); setOpen(false) } })
  return (<>
    <div className="row"><h1 style={{ flex: 1 }}>Pacientes</h1>
      <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={all} onChange={e => setAll(e.target.checked)} /> arquivados</label>
      <button onClick={() => setOpen(!open)}>{open ? 'Fechar' : 'Novo paciente'}</button></div>
    {open && <PatientForm onSubmit={f => add.mutate(f)} error={(add.error as Error | null)?.message} />}
    <div className="card"><table><thead><tr><th>Nome</th><th>Telefone</th><th>Sessão</th><th>Cancelamento</th></tr></thead>
      <tbody>{data.filter(p => all || p.active).map(p => <tr key={p.id}><td><Link to={`/pacientes/${p.id}`}>{p.full_name}</Link>{!p.active && ' (arquivado)'}</td>
        <td>{p.phone}</td><td>{brl(p.session_price)}</td><td>{brl(p.cancel_price)}</td></tr>)}</tbody></table>
      {!data.length && <p>Nenhum paciente cadastrado.</p>}</div>
  </>)
}
