import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../lib/supabase'

interface Assign { id: string; test_id: string; token: string; status: string; score: number | null; interpretation: string | null; created_at: string; completed_at: string | null; test_definitions: { name: string } }

export default function PatientTests({ patientId }: { patientId: string }) {
  const qc = useQueryClient(); const [testId, setTestId] = useState(''); const [copied, setCopied] = useState('')
  const tests = useQuery({ queryKey: ['tests'], queryFn: async () => (await supabase.from('test_definitions').select('id, name').order('name')).data ?? [] })
  const list = useQuery({ queryKey: ['assign', patientId], queryFn: async () => {
    const { data, error } = await supabase.from('test_assignments').select('*, test_definitions(name)').eq('patient_id', patientId).order('created_at'); if (error) throw error
    return data as Assign[] } })
  const create = useMutation({ mutationFn: async () => { const { error } = await supabase.from('test_assignments').insert({ patient_id: patientId, test_id: testId }); if (error) throw error },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['assign', patientId] }) })
  const link = (t: string) => `${location.origin}/t/${t}`
  const done = (list.data ?? []).filter(a => a.status === 'done')
  const names = [...new Set(done.map(a => a.test_definitions.name))]

  return (<>
    <div className="card row"><select style={{ width: 'auto', flex: 1 }} value={testId} onChange={e => setTestId(e.target.value)}>
      <option value="">Escolha um teste…</option>{tests.data?.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      <button disabled={!testId} onClick={() => create.mutate()}>Gerar link exclusivo</button></div>
    <div className="card"><table><thead><tr><th>Teste</th><th>Enviado</th><th>Status</th><th>Pontos</th><th>Interpretação</th><th></th></tr></thead>
      <tbody>{[...(list.data ?? [])].reverse().map(a => <tr key={a.id}><td>{a.test_definitions.name}</td><td>{new Date(a.created_at).toLocaleDateString('pt-BR')}</td>
        <td>{a.status === 'done' ? 'Respondido' : 'Pendente'}</td><td>{a.score ?? '—'}</td><td>{a.interpretation ?? ''}</td>
        <td>{a.status === 'pending' && <button className="ghost" onClick={() => { navigator.clipboard.writeText(link(a.token)); setCopied(a.id) }}>{copied === a.id ? 'Copiado ✓' : 'Copiar link'}</button>}</td></tr>)}</tbody></table>
      <p className="mut">Links valem por 30 dias e só podem ser respondidos uma vez.</p></div>
    {names.map(n => { const pts = done.filter(a => a.test_definitions.name === n).map(a => ({ data: new Date(a.completed_at!).toLocaleDateString('pt-BR'), pontos: a.score }))
      return <div className="card" key={n}><b>{n} — evolução</b><div style={{ height: 220 }}><ResponsiveContainer>
        <LineChart data={pts}><CartesianGrid strokeDasharray="3 3" stroke="var(--line)" /><XAxis dataKey="data" stroke="var(--mut)" /><YAxis stroke="var(--mut)" /><Tooltip />
          <Line dataKey="pontos" stroke="var(--pri)" strokeWidth={2} dot /></LineChart></ResponsiveContainer></div></div> })}
  </>)
}
